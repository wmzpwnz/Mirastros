from fastapi import APIRouter, Depends, UploadFile, File, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from pydantic import BaseModel, Field
from typing import List
from app.core.database import get_db
from app.core.deps import require_admin, get_current_user
from datetime import datetime, timezone
from fastapi import Response, Query
from app.models.user import User
from app.services.rag import ELIGIBLE_SQL, rag_service, select_quote, citation
from app.services.llm import llm_service
from app.services.motifs import MOTIFS
from app.services.source_queue import candidates, verify_excerpt, TARGETS
from app.core.config import get_settings
from app.models.document import Document
from sqlalchemy import select, text
import PyPDF2
from fastapi import Form
from sqlalchemy import delete
from app.models.document import DocumentChunk
from starlette.concurrency import run_in_threadpool
import io

router = APIRouter(prefix="/documents", tags=["Documents"])

class DocumentCreate(BaseModel):
    title: str
    content: str
    source: str = None
    category: str = None

class DocumentResponse(BaseModel):
    id: int
    title: str
    source: str = None
    category: str = None

async def editor(user: User = Depends(require_admin)):
    if not user.email_verified:
        raise HTTPException(403, "Подтвердите адрес редактора.")
    return user


def pdf_pages(data):
    try:
        reader = PyPDF2.PdfReader(io.BytesIO(data))
        if reader.is_encrypted or len(reader.pages) > 500:
            raise ValueError()
        pages = [(page.extract_text() or "").replace("\x00", "") for page in reader.pages]
    except Exception as exc:
        raise HTTPException(422, "Нужен открытый текстовый PDF до 500 страниц.") from exc
    if not any(p.strip() for p in pages):
        raise HTTPException(422, "В PDF нет текста. Для скана нужен OCR.")
    return pages


@router.get("/review")
async def review(response: Response, category: str = Query(max_length=60),
                 q: str = Query("", max_length=120), offset: int = Query(0, ge=0),
                 priority: bool = False, db: AsyncSession = Depends(get_db),
                 user: User = Depends(editor)):
    response.headers["Cache-Control"] = "private, no-store"
    released = await db.scalars(select(Document.provenance["original"]["locator"].as_string()).where(
        Document.category == category, Document.provenance["status"].as_string() == "released"))
    return await run_in_threadpool(candidates, category, q, offset, priority, released.all())


@router.post("/editions")
async def release_edition(
    title: str = Form(..., max_length=255), author: str = Form(..., max_length=200),
    source: str = Form(..., max_length=255), category: str = Form(..., max_length=100),
    school: str = Form(..., max_length=160), edition: str = Form(..., max_length=160),
    rights: str = Form(..., max_length=300), confirmed: bool = Form(False),
    locator: str = Form("", max_length=80),
    translation: str = Form("", max_length=5000), translator: str = Form("", max_length=120),
    content: str = Form("", max_length=1_000_000), file: UploadFile | None = File(None),
    db: AsyncSession = Depends(get_db), user: User = Depends(editor)
):
    fields = [title, author, source, category, school, edition, rights]
    if not confirmed or not all(v.strip() for v in fields) or bool(file) == bool(content.strip()):
        raise HTTPException(422, "Укажите реквизиты, права и один источник текста.")
    pages = None
    if file:
        data = await file.read(10_000_001)
        if len(data) > 10_000_000:
            raise HTTPException(413, "PDF больше 10 МБ.")
        pages = await run_in_threadpool(pdf_pages, data)
        content = "\n".join(pages)
    if len(content) > 1_000_000 or "\x00" in content:
        raise HTTPException(422, "Проверьте текст и объём издания.")
    meta = dict(status="released", author=author.strip(), edition=edition.strip(),
                school=school.strip(), rights=rights.strip(), editor=str(user.id))
    if isinstance(locator, str) and locator:
        try:
            meta["original"] = verify_excerpt(locator, category, source, author, content)
        except ValueError as exc:
            raise HTTPException(422, "Фрагмент или источник не совпадает с оригиналом.") from exc
    text_ru = translation.strip() if isinstance(translation, str) else ""
    credit = translator.strip() if isinstance(translator, str) else ""
    if text_ru or credit:
        if ("original" not in meta or not text_ru or not credit or "\x00" in text_ru
                or "\x00" in credit or not any("а" <= c <= "я" for c in text_ru.lower())):
            raise HTTPException(422, "Для перевода нужны оригинал из архива, русский текст и подпись переводчика.")
        meta["original"]["text"] = content.strip()
        meta["translator"] = credit
        content = text_ru
    key = await rag_service.ingest_document(db, title.strip(), content, source.strip(),
                                            category.strip(), pages=pages, provenance=meta)
    return {"id": key}


@router.get("/coverage")
async def coverage(response: Response, db: AsyncSession = Depends(get_db),
                   _: User = Depends(editor)):
    """Count eligible documents independent of pagination, chunks and embedding model."""
    response.headers["Cache-Control"] = "private, no-store"
    totals = (await db.execute(text(f"""
        SELECT d.category, count(DISTINCT coalesce(
            nullif(d.provenance->'original'->>'locator',''), lower(trim(d.content))
        )) AS materials, count(DISTINCT d.provenance->>'school') AS schools
        FROM documents d WHERE {ELIGIBLE_SQL}
          AND EXISTS (SELECT 1 FROM document_chunks c WHERE c.document_id=d.id)
        GROUP BY d.category
    """))).all()
    counts = {category: (count, schools) for category, count, schools in totals}
    return [dict(category=key, target=target, materials=counts.get(key, (0, 0))[0],
                 schools=counts.get(key, (0, 0))[1]) for key, target in TARGETS.items()]


@router.get("/schools")
async def schools(category: str = Query(min_length=1, max_length=100),
                  db: AsyncSession = Depends(get_db), _: User = Depends(editor)):
    return (await db.scalars(text(f"""
        SELECT DISTINCT d.provenance->>'school' AS school FROM documents d
        WHERE d.category=:category AND {ELIGIBLE_SQL}
          AND EXISTS (SELECT 1 FROM document_chunks c WHERE c.document_id=d.id)
        ORDER BY school
    """), {"category": category})).all()


class Search(BaseModel):
    school: str | None = Field(None, min_length=1, max_length=160)
    query: str = Field(min_length=2, max_length=500)
    category: str = Field(min_length=1, max_length=100)


@router.post("/search")
async def search(request: Search, db: AsyncSession = Depends(get_db),
                 _: User = Depends(editor)):
    results = await rag_service.retrieve(db, request.query, category=request.category, school=request.school)
    return {"results": [{"id": row["id"], "citation": row["citation"], "text": row["text"],
                          "semantic": row["similarity"] > 0} for row in results]}


@router.post("/quote")
async def quote(request: Search, db: AsyncSession = Depends(get_db),
                _: User = Depends(editor)):
    if not get_settings().LIBRARY_AI_PREVIEW:
        raise HTTPException(503, "Подбор цитаты через DeepSeek выключен.")
    chunks = await rag_service.retrieve(db, request.query, category=request.category, school=request.school)
    try:
        return {"match": await select_quote(request.query, chunks, llm_service)}
    except Exception as exc:
        raise HTTPException(503, "Подбор цитаты временно недоступен.") from exc




class Passage(BaseModel):
    motif: str
    quote: str = Field(min_length=12, max_length=350)
    confirmed: bool = False


@router.post("/passages/{chunk_id}")
async def approve(chunk_id: int, passage: Passage, db: AsyncSession = Depends(get_db),
                  user: User = Depends(editor)):
    if not passage.confirmed or passage.motif not in MOTIFS:
        raise HTTPException(422, "Выберите образ и подтвердите права на показ.")
    doc = await db.scalar(select(Document).join(DocumentChunk, Document.id == DocumentChunk.document_id)
                          .where(DocumentChunk.id == chunk_id).with_for_update(of=Document))
    if not doc or doc.category not in ("dreams", "tarot"):
        raise HTTPException(404, "Фрагмент недоступен.")
    meta = doc.provenance or {}
    if meta.get("status") != "released" or not meta.get("rights"):
        raise HTTPException(409, "Издание не выпущено или не указаны права.")
    body = await db.scalar(select(DocumentChunk.chunk_text).where(
        DocumentChunk.id == chunk_id, DocumentChunk.document_id == doc.id))
    quote = passage.quote.strip()
    if not body or len(quote) < 12 or quote not in body:
        raise HTTPException(422, "Нужна точная цитата из выбранного фрагмента.")
    approved = dict(meta.get("passages", {}))
    if passage.motif in approved:
        raise HTTPException(409, "Для этого образа уже есть цитата. Сначала отзовите её.")
    approved[passage.motif] = dict(id=chunk_id, quote=quote, editor=str(user.id),
                                    at=datetime.now(timezone.utc).isoformat())
    doc.provenance = dict(meta, passages=approved)
    await db.commit()
    return {"ok": True}


@router.delete("/passages/{chunk_id}/{motif}")
async def revoke(chunk_id: int, motif: str, db: AsyncSession = Depends(get_db),
                 _: User = Depends(editor)):
    doc = await db.scalar(select(Document).join(DocumentChunk, Document.id == DocumentChunk.document_id)
                          .where(DocumentChunk.id == chunk_id).with_for_update(of=Document))
    meta = doc.provenance if doc and doc.provenance else {}
    approved = dict(meta.get("passages", {}))
    if approved.get(motif, {}).get("id") != chunk_id:
        raise HTTPException(404, "Цитата недоступна.")
    del approved[motif]
    doc.provenance = dict(meta, passages=approved)
    await db.commit()
    return {"ok": True}


@router.get("/passages")
async def passages(response: Response, db: AsyncSession = Depends(get_db),
                   _: User = Depends(get_current_user)):
    """Return a common catalogue. Never request the reader's question or dream."""
    response.headers["Cache-Control"] = "private, no-store"
    rows = (await db.execute(text("""
        SELECT dc.id, dc.page_number, dc.chunk_index, d.title, d.source, d.category, d.provenance,
               p.key AS motif, p.value->>'quote' AS quote
        FROM documents d
        CROSS JOIN LATERAL json_each(d.provenance->'passages') p
        JOIN document_chunks dc ON dc.document_id=d.id AND dc.id=(p.value->>'id')::int
        WHERE d.provenance->>'status'='released' AND d.category IN ('dreams','tarot')
          AND length(trim(d.provenance->>'rights'))>0
          AND length(p.value->>'quote') BETWEEN 12 AND 350
          AND strpos(dc.chunk_text,p.value->>'quote')>0
        ORDER BY d.id DESC, dc.id, p.key
    """))).mappings()
    return [dict(id=r["id"], motif=r["motif"], category=r["category"], quote=r["quote"],
                 source=r["source"], citation=citation(r)) for r in rows if r["motif"] in MOTIFS]


@router.get("/editions")
async def editions(db: AsyncSession = Depends(get_db), _: User = Depends(editor)):
    docs = (await db.scalars(select(Document).order_by(Document.id.desc()).limit(100))).all()
    return [{"id": d.id, "title": d.title, "category": d.category,
             "released": bool(d.provenance and d.provenance.get("status") == "released")}
            for d in docs]


@router.post("/upload", response_model=DocumentResponse)
async def upload_document(
    doc: DocumentCreate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(editor)
):
    """Upload and ingest a document"""
    doc_id = await rag_service.ingest_document(
        db,
        title=doc.title,
        content=doc.content,
        source=doc.source,
        category=doc.category
    )
    
    result = await db.execute(select(Document).where(Document.id == doc_id))
    document = result.scalar_one()
    
    return DocumentResponse(
        id=document.id,
        title=document.title,
        source=document.source,
        category=document.category
    )

@router.post("/upload-pdf", response_model=DocumentResponse)
async def upload_pdf(
    file: UploadFile = File(...),
    category: str = None,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(editor)
):
    """Upload and ingest a PDF document"""
    if not file.filename.endswith('.pdf'):
        raise HTTPException(status_code=400, detail="Only PDF files are supported")
    
    data = await file.read(10_000_001)
    if len(data) > 10_000_000:
        raise HTTPException(413, "PDF больше 10 МБ.")
    pages = await run_in_threadpool(pdf_pages, data)
    text = "\n".join(pages)

    # Ingest
    doc_id = await rag_service.ingest_document(
        db,
        title=file.filename,
        content=text,
        pages=pages,
        source=file.filename,
        category=category
    )
    
    result = await db.execute(select(Document).where(Document.id == doc_id))
    document = result.scalar_one()
    
    return DocumentResponse(
        id=document.id,
        title=document.title,
        source=document.source,
        category=document.category
    )

@router.get("/", response_model=List[DocumentResponse])
async def list_documents(
    category: str = None,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(editor)
):
    """List all documents"""
    query = select(Document)
    if category:
        query = query.where(Document.category == category)
    
    result = await db.execute(query)
    documents = result.scalars().all()
    
    return [
        DocumentResponse(
            id=doc.id,
            title=doc.title,
            source=doc.source,
            category=doc.category
        )
        for doc in documents
    ]

@router.get("/{document_id}", response_model=DocumentResponse)
async def get_document(
    document_id: int,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(editor)
):
    """Get a specific document"""
    result = await db.execute(select(Document).where(Document.id == document_id))
    document = result.scalar_one_or_none()
    
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")
    
    return DocumentResponse(
        id=document.id,
        title=document.title,
        source=document.source,
        category=document.category
    )

@router.put("/{document_id}", response_model=DocumentResponse)
async def update_document(
    document_id: int,
    doc: DocumentCreate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(editor)
):
    """Update a document"""
    result = await db.execute(select(Document).where(Document.id == document_id))
    document = result.scalar_one_or_none()
    
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")
    
    if document.provenance:
        raise HTTPException(409, "Создайте новую редакцию источника.")
    await rag_service.ingest_document(db, doc.title, doc.content, doc.source or document.source,
                                      doc.category or document.category, existing=document)

    return DocumentResponse(
        id=document.id,
        title=document.title,
        source=document.source,
        category=document.category
    )

@router.delete("/{document_id}")
async def delete_document(
    document_id: int,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(editor)
):
    """Delete a document and its chunks"""
    result = await db.execute(select(Document).where(Document.id == document_id))
    document = result.scalar_one_or_none()
    
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")
    
    await db.execute(delete(DocumentChunk).where(DocumentChunk.document_id == document_id))
    await db.delete(document)
    await db.commit()
    
    return {"message": "Document deleted successfully"}

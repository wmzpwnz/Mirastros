from fastapi import APIRouter, Depends, UploadFile, File, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from pydantic import BaseModel, Field
from typing import List
from app.core.database import get_db
from app.core.deps import require_admin
from app.models.user import User
from app.services.rag import rag_service, select_quote
from app.services.llm import llm_service
from app.core.config import get_settings
from app.models.document import Document
from sqlalchemy import select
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


@router.post("/editions")
async def release_edition(
    title: str = Form(..., max_length=255), author: str = Form(..., max_length=200),
    source: str = Form(..., max_length=255), category: str = Form(..., max_length=100),
    school: str = Form(..., max_length=160), edition: str = Form(..., max_length=160),
    rights: str = Form(..., max_length=300), confirmed: bool = Form(False),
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
    key = await rag_service.ingest_document(db, title.strip(), content, source.strip(),
                                            category.strip(), pages=pages, provenance=meta)
    return {"id": key}


class Search(BaseModel):
    query: str = Field(min_length=2, max_length=500)
    category: str = Field(min_length=1, max_length=100)


@router.post("/search")
async def search(request: Search, db: AsyncSession = Depends(get_db),
                 _: User = Depends(editor)):
    results = await rag_service.retrieve(db, request.query, category=request.category)
    return {"results": [{"id": row["id"], "citation": row["citation"], "text": row["text"],
                          "semantic": row["similarity"] > 0} for row in results]}


@router.post("/quote")
async def quote(request: Search, db: AsyncSession = Depends(get_db),
                _: User = Depends(editor)):
    if not get_settings().LIBRARY_AI_PREVIEW:
        raise HTTPException(503, "Подбор цитаты через DeepSeek выключен.")
    chunks = await rag_service.retrieve(db, request.query, category=request.category)
    try:
        return {"match": await select_quote(request.query, chunks, llm_service)}
    except Exception as exc:
        raise HTTPException(503, "Подбор цитаты временно недоступен.") from exc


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
    db: AsyncSession = Depends(get_db)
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
    db: AsyncSession = Depends(get_db)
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

"""Local BGE-M3 inference. No remote code, downloads or personal index."""
import asyncio
import hashlib
import logging
from pathlib import Path
from threading import Lock

from sqlalchemy import select, func
from sqlalchemy.dialects.postgresql import insert
from app.models.document import DenseChunk, DocumentChunk, Document

log = logging.getLogger(__name__)


class LocalModel:
    def __init__(self, directory, width):
        import onnxruntime as rt
        from tokenizers import Tokenizer
        folder = Path(directory)
        model, tokenizer = folder / "model_quantized.onnx", folder / "tokenizer.json"
        digest = hashlib.sha256()
        for file in (model, tokenizer):
            with file.open("rb") as f:
                for block in iter(lambda: f.read(1024*1024), b""):
                    digest.update(block)
        self.key = "cls512-v1:" + digest.hexdigest()
        self.tokenizer = Tokenizer.from_file(str(tokenizer))
        self.tokenizer.enable_truncation(max_length=512)
        self.tokenizer.enable_padding(pad_id=self.tokenizer.token_to_id("<pad>"), pad_token="<pad>")
        options = rt.SessionOptions()
        options.intra_op_num_threads = 2
        self.session = rt.InferenceSession(str(model), options, providers=["CPUExecutionProvider"])
        if self.session.get_outputs()[0].shape[-1] != width:
            raise ValueError("Unexpected ONNX output size")
        self.lock = Lock()

    def run(self, texts):
        import numpy as np
        with self.lock:
            tokens = self.tokenizer.encode_batch(texts)
            output = self.session.run(None, {
                "input_ids": np.asarray([t.ids for t in tokens], dtype=np.int64),
                "attention_mask": np.asarray([t.attention_mask for t in tokens], dtype=np.int64)
            })[0]
            if not np.isfinite(output).all():
                raise ValueError("Non-finite model output")
            if output.ndim == 2:
                return output[:, 0].tolist()
            vectors = output[:, 0, :]
            norms = np.linalg.norm(vectors, axis=1, keepdims=True)
            if (norms == 0).any():
                raise ValueError("Empty embedding")
            return (vectors / norms).tolist()


class DenseSearch:
    encoder = None
    ranker = None

    async def load(self, settings):
        for attr, folder, width in (("encoder", settings.BGE_M3_DIR, 1024),
                                    ("ranker", settings.BGE_RERANKER_DIR, 1)):
            if folder:
                try:
                    setattr(self, attr, await asyncio.to_thread(LocalModel, folder, width))
                except Exception:
                    log.warning("Local %s unavailable", attr)

    async def index(self, db, doc_id=None):
        """One bounded batch, safe to resume after a failed job."""
        if self.encoder is None:
            raise RuntimeError("BGE-M3 is not loaded")
        query = (select(DocumentChunk.id, DocumentChunk.chunk_text)
                 .join(Document, Document.id == DocumentChunk.document_id)
                 .outerjoin(DenseChunk, DenseChunk.chunk_id == DocumentChunk.id)
                 .where(Document.provenance["status"].as_string() == "released",
                        func.length(func.trim(Document.provenance["rights"].as_string())) > 0,
                        DenseChunk.encoder.is_distinct_from(self.encoder.key)))
        if doc_id is not None:
            query = query.where(Document.id == doc_id)
        rows = (await db.execute(query.order_by(DocumentChunk.id).limit(8))).all()
        if not rows:
            return 0
        vectors = await asyncio.to_thread(self.encoder.run, [r.chunk_text for r in rows])
        stmt = insert(DenseChunk).values([
            dict(chunk_id=r.id, encoder=self.encoder.key, embedding=v)
            for r, v in zip(rows, vectors, strict=True)])
        await db.execute(stmt.on_conflict_do_update(index_elements=["chunk_id"],
            set_={"embedding": stmt.excluded.embedding, "encoder": stmt.excluded.encoder}))
        return len(rows)


dense = DenseSearch()

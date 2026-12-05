# Quick check of the embedding model (GUIDE step 5.5; downloads ~130 MB the first time)
# Run: uv run --env-file .env python scripts/check_embeddings.py
import os

import numpy as np
from fastembed import TextEmbedding

model = TextEmbedding(os.environ["EMBEDDING_MODEL"], cache_dir=os.environ["FASTEMBED_CACHE_DIR"])

QUERY_PREFIX = "Represent this sentence for searching relevant passages: "
passages = [
    "Either party may terminate this agreement with 30 days written notice.",
    "The office cafeteria serves lunch from noon to 2 pm.",
]
question = QUERY_PREFIX + "How much notice do I need to give to end the contract?"

p_vecs = np.array(list(model.embed(passages)))
q_vec = np.array(list(model.embed([question]))[0])

print("Vector length:", len(q_vec))  # must be 384
for text, v in zip(passages, p_vecs, strict=True):
    score = float(np.dot(q_vec, v) / (np.linalg.norm(q_vec) * np.linalg.norm(v)))
    print(f"{score:.3f}  {text}")

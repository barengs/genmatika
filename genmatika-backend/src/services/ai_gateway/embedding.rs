/// Dimensi embedding sesuai kontrak `knowledge_embeddings.embedding VECTOR(768)`.
pub const EMBEDDING_DIM: usize = 768;

/// Embedding deterministik berbasis hashed bag-of-words.
///
/// Penyedia production dapat menggantikan ini dengan Gemini embedding API;
/// implementasi ini sengaja lokal agar RAG dapat diuji tanpa kredensial luar.
pub fn embed(text: &str) -> Vec<f32> {
    let mut vector = vec![0.0f32; EMBEDDING_DIM];
    for token in text
        .to_lowercase()
        .split(|c: char| !c.is_alphanumeric())
        .filter(|t| t.chars().count() > 1)
    {
        let mut hash: u64 = 1469598103934665603;
        for byte in token.bytes() {
            hash ^= byte as u64;
            hash = hash.wrapping_mul(1099511628211);
        }
        let idx = (hash % EMBEDDING_DIM as u64) as usize;
        // Bobot positif => cosine selalu >= 0 dan merepresentasikan overlap token.
        vector[idx] += 1.0;
    }
    let norm = vector.iter().map(|v| v * v).sum::<f32>().sqrt();
    if norm > 0.0 {
        for value in &mut vector {
            *value /= norm;
        }
    }
    vector
}

pub fn cosine(a: &[f32], b: &[f32]) -> f64 {
    if a.len() != b.len() || a.is_empty() {
        return 0.0;
    }
    let dot: f64 = a.iter().zip(b).map(|(x, y)| (*x as f64) * (*y as f64)).sum();
    dot.clamp(-1.0, 1.0)
}

/// Format literal pgvector: `[0.1,0.2,...]`.
pub fn to_pgvector(vector: &[f32]) -> String {
    let values = vector
        .iter()
        .map(|v| format!("{v:.6}"))
        .collect::<Vec<_>>()
        .join(",");
    format!("[{values}]")
}

/// Membaca embedding baik dari kolom `VECTOR(768)` maupun dari JSON text.
pub fn from_stored(raw: &str) -> Option<Vec<f32>> {
    let trimmed = raw.trim();
    let inner = trimmed.strip_prefix('[')?.strip_suffix(']')?;
    if inner.trim().is_empty() {
        return None;
    }
    let values = inner
        .split(',')
        .map(|part| part.trim().parse::<f32>().ok())
        .collect::<Option<Vec<_>>>()?;
    (values.len() == EMBEDDING_DIM).then_some(values)
}

/// Memotong materi menjadi chunk dengan overlap agar konteks tidak terputus.
pub fn chunk_text(text: &str, max_chars: usize, overlap: usize) -> Vec<String> {
    let clean = text.trim();
    if clean.is_empty() {
        return Vec::new();
    }
    if clean.chars().count() <= max_chars {
        return vec![clean.to_string()];
    }
    let chars: Vec<char> = clean.chars().collect();
    let mut chunks = Vec::new();
    let mut start = 0;
    while start < chars.len() {
        let end = (start + max_chars).min(chars.len());
        let chunk: String = chars[start..end].iter().collect();
        chunks.push(chunk.trim().to_string());
        if end == chars.len() {
            break;
        }
        start = end.saturating_sub(overlap).max(start + 1);
    }
    chunks
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn embedding_roundtrip_and_similarity() {
        let text = "RIASEC minat karier realistik investigatif";
        let vector = embed(text);
        assert_eq!(vector.len(), EMBEDDING_DIM);
        let literal = to_pgvector(&vector);
        let parsed = from_stored(&literal).expect("vector literal can be parsed");
        assert_eq!(parsed.len(), EMBEDDING_DIM);
        assert!(cosine(&vector, &parsed) > 0.999);
        assert!(cosine(&vector, &embed("sepenuhnya topik berbeda")) < 0.8);
    }

    #[test]
    fn chunking_keeps_overlap_and_covers_text() {
        let text = "a".repeat(500);
        let chunks = chunk_text(&text, 200, 20);
        assert_eq!(chunks.len(), 3);
        assert!(chunks.iter().all(|c| c.chars().count() <= 200));
    }
}

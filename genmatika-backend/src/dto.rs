use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct PaginationMeta {
    pub page: u64,
    pub per_page: u64,
    pub total: u64,
    pub total_pages: u64,
}

impl PaginationMeta {
    pub fn new(page: u64, per_page: u64, total: u64) -> Self {
        let safe_per_page = per_page.max(1);
        let total_pages = if total == 0 {
            1
        } else {
            (total + safe_per_page - 1) / safe_per_page
        };
        Self {
            page,
            per_page: safe_per_page,
            total,
            total_pages,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ApiResponse<T> {
    pub success: bool,
    pub message: String,
    pub data: T,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub meta: Option<PaginationMeta>,
}

impl<T> ApiResponse<T> {
    pub fn ok(message: impl Into<String>, data: T) -> Self {
        Self {
            success: true,
            message: message.into(),
            data,
            meta: None,
        }
    }

    pub fn paginated(message: impl Into<String>, data: T, meta: PaginationMeta) -> Self {
        Self {
            success: true,
            message: message.into(),
            data,
            meta: Some(meta),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ErrorResponse {
    pub success: bool,
    pub message: String,
    pub error_code: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct TableQuery {
    #[serde(default = "default_page", deserialize_with = "de_u64_flexible")]
    pub page: u64,
    #[serde(default = "default_per_page", deserialize_with = "de_u64_flexible")]
    pub per_page: u64,
    #[serde(default)]
    pub search: Option<String>,
    #[serde(default)]
    pub status: Option<String>,
    #[serde(default)]
    pub sort_by: Option<String>,
    #[serde(default)]
    pub sort_dir: Option<String>,
}

fn de_u64_flexible<'de, D>(deserializer: D) -> Result<u64, D::Error>
where
    D: serde::Deserializer<'de>,
{
    struct U64Visitor;

    impl<'de> serde::de::Visitor<'de> for U64Visitor {
        type Value = u64;

        fn expecting(&self, formatter: &mut std::fmt::Formatter) -> std::fmt::Result {
            formatter.write_str("bilangan bulat positif atau string angka")
        }

        fn visit_u64<E>(self, value: u64) -> Result<u64, E> {
            Ok(value)
        }

        fn visit_i64<E>(self, value: i64) -> Result<u64, E>
        where
            E: serde::de::Error,
        {
            if value >= 0 {
                Ok(value as u64)
            } else {
                Err(E::custom("nilai tidak boleh negatif"))
            }
        }

        fn visit_str<E>(self, value: &str) -> Result<u64, E>
        where
            E: serde::de::Error,
        {
            value.trim().parse::<u64>().map_err(E::custom)
        }
    }

    deserializer.deserialize_any(U64Visitor)
}

fn default_page() -> u64 {
    1
}

fn default_per_page() -> u64 {
    10
}

impl TableQuery {
    pub fn normalized_page(&self) -> u64 {
        self.page.max(1)
    }

    pub fn normalized_per_page(&self) -> u64 {
        self.per_page.clamp(1, 100)
    }

    pub fn offset(&self) -> u64 {
        (self.normalized_page() - 1) * self.normalized_per_page()
    }
}

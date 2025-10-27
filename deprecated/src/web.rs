use axum::{
    extract::State,
    http::StatusCode,
    response::{Html, IntoResponse, sse::{Event, Sse}},
    routing::{get, post},
    Json, Router,
};
use futures::stream::Stream;
use serde::{Deserialize, Serialize};
use std::convert::Infallible;
use std::sync::Arc;
use tokio::sync::{broadcast, RwLock};
use tokio_stream::wrappers::BroadcastStream;
use tokio_stream::StreamExt as _;

use crate::ChatMessage;

#[derive(Clone)]
pub struct AppState {
    pub messages: Arc<RwLock<Vec<ChatMessage>>>,
    pub tx: broadcast::Sender<ChatMessage>,
}

#[derive(Debug, Deserialize)]
pub struct CaptureConfig {
    pub url: String,
    pub filter: Option<String>,
    pub min_rant: Option<u32>,
}

#[derive(Debug, Serialize)]
pub struct MessageWithRead {
    #[serde(flatten)]
    pub message: ChatMessage,
    pub read: bool,
}

pub async fn serve_ui(state: AppState) -> Result<(), Box<dyn std::error::Error>> {
    let app = Router::new()
        .route("/", get(index_handler))
        .route("/api/messages", get(get_messages))
        .route("/api/messages/stream", get(stream_messages))
        .route("/api/messages/:id/read", post(mark_read))
        .with_state(state);

    let listener = tokio::net::TcpListener::bind("127.0.0.1:3000").await?;
    println!("🌐 Web UI available at: http://localhost:3000");
    
    axum::serve(listener, app).await?;
    Ok(())
}

async fn index_handler() -> Html<&'static str> {
    Html(include_str!("../static/index.html"))
}

async fn get_messages(
    State(state): State<AppState>,
) -> Json<Vec<ChatMessage>> {
    let messages = state.messages.read().await;
    Json(messages.clone())
}

async fn stream_messages(
    State(state): State<AppState>,
) -> Sse<impl Stream<Item = Result<Event, Infallible>>> {
    let rx = state.tx.subscribe();
    let stream = BroadcastStream::new(rx)
        .filter_map(|msg| match msg {
            Ok(msg) => Some(Ok(Event::default().json_data(msg).unwrap())),
            Err(_) => None,
        });

    Sse::new(stream)
}

async fn mark_read(
    State(_state): State<AppState>,
) -> impl IntoResponse {
    StatusCode::OK
}

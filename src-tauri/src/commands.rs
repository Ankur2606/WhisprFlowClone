/*
 * commands.rs - Backend commands that the frontend can call
 * 
 * These are like API endpoints but for a desktop app.
 * The frontend calls these using invoke('command_name', { args })
 * 
 * We handle:
 * - Typing text at the cursor (like pasting but without clipboard)
 * - Clipboard stuff
 * - Saving/loading transcripts to a file
 * - Saving/loading the API key
 */

use enigo::{Enigo, Keyboard, Settings};
use arboard::Clipboard;
use serde::{Deserialize, Serialize};
use chrono::Utc;
use std::fs;
use std::path::PathBuf;
use tauri::Manager;


// DATA STRUCTURES


// this is what a saved transcript looks like
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TranscriptSegment {
    pub id: String,        // unique id (we use timestamp)
    pub timestamp: String, // when it was recorded
    pub text: String,      // the actual transcript
}


// TEXT INSERTION
// this is the cool part - we can type text into ANY app!
// we use the enigo library to simulate keyboard input


#[tauri::command]
pub fn insert_text_at_cursor(text: String) -> Result<(), String> {
    // create an enigo instance - it's like a virtual keyboard
    let mut enigo = Enigo::new(&Settings::default()).map_err(|e| e.to_string())?;
    // type the text character by character
    enigo.text(&text).map_err(|e| e.to_string())?;
    Ok(())
}


// CLIPBOARD
// simple clipboard copy - we use the arboard library


#[tauri::command]
pub fn copy_to_clipboard(text: String) -> Result<(), String> {
    let mut clipboard = Clipboard::new().map_err(|e| e.to_string())?;
    clipboard
        .set_text(text)
        .map_err(|e| format!("Clipboard error: {}", e))
}


// TRANSCRIPT STORAGE
// we save transcripts to a json file in the app data folder
// we only keep the 10 most recent ones


#[tauri::command]
pub fn save_segment(text: String, app_handle: tauri::AppHandle) -> Result<TranscriptSegment, String> {
    // create a new segment with current timestamp
    let segment = TranscriptSegment {
        id: Utc::now().timestamp_millis().to_string(),
        timestamp: Utc::now().to_rfc3339(),
        text,
    };

    let segments_path = get_segments_path(&app_handle)?;
    let mut segments = load_segments(app_handle.clone())?;
    
    // add new segment at the top (most recent first)
    segments.insert(0, segment.clone());
    
    // IMPORTANT: only keep top 10 so the file doesn't get huge
    segments.truncate(10);

    // save to file as pretty json
    let json = serde_json::to_string_pretty(&segments).map_err(|e| e.to_string())?;
    fs::write(segments_path, json).map_err(|e| format!("Failed to write segments: {}", e))?;

    Ok(segment)
}

#[tauri::command]
pub fn load_segments(app_handle: tauri::AppHandle) -> Result<Vec<TranscriptSegment>, String> {
    let segments_path = get_segments_path(&app_handle)?;
    
    // if file doesn't exist yet, return empty list
    if !segments_path.exists() {
        return Ok(Vec::new());
    }

    let content = fs::read_to_string(&segments_path)
        .map_err(|e| format!("Failed to read segments: {}", e))?;
    
    let mut segments: Vec<TranscriptSegment> = serde_json::from_str(&content)
        .unwrap_or_else(|_| Vec::new());
    
    // sort by timestamp so newest is first
    segments.sort_by(|a, b| b.timestamp.cmp(&a.timestamp));
    
    // only return top 10
    segments.truncate(10);

    Ok(segments)
}


// API KEY STORAGE
// we save the deepgram api key to a config file
// so users don't have to enter it every time


#[tauri::command]
pub fn save_api_key(key: String, app_handle: tauri::AppHandle) -> Result<(), String> {
    let config_path = get_config_path(&app_handle)?;
    let mut config = load_config(&app_handle)?;
    config.insert("api_key".to_string(), key);

    let json = serde_json::to_string_pretty(&config).map_err(|e| e.to_string())?;
    fs::write(config_path, json).map_err(|e| format!("Failed to write config: {}", e))?;

    Ok(())
}

#[tauri::command]
pub fn load_api_key(app_handle: tauri::AppHandle) -> Result<Option<String>, String> {
    let config = load_config(&app_handle)?;
    Ok(config.get("api_key").cloned())
}


// HELPER FUNCTIONS
// these get the paths where we store our data
// tauri gives us a nice app data folder to use


fn get_segments_path(app_handle: &tauri::AppHandle) -> Result<PathBuf, String> {
    let app_dir = app_handle
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to get app data dir: {}", e))?;
    
    // create the folder if it doesn't exist
    fs::create_dir_all(&app_dir).map_err(|e| format!("Failed to create app dir: {}", e))?;
    Ok(app_dir.join("segments.json"))
}

fn get_config_path(app_handle: &tauri::AppHandle) -> Result<PathBuf, String> {
    let app_dir = app_handle
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to get app data dir: {}", e))?;
    
    fs::create_dir_all(&app_dir).map_err(|e| format!("Failed to create app dir: {}", e))?;
    Ok(app_dir.join("config.json"))
}

fn load_config(app_handle: &tauri::AppHandle) -> Result<std::collections::HashMap<String, String>, String> {
    let config_path = get_config_path(app_handle)?;
    
    if !config_path.exists() {
        return Ok(std::collections::HashMap::new());
    }

    let content = fs::read_to_string(&config_path)
        .map_err(|e| format!("Failed to read config: {}", e))?;
    
    let config: std::collections::HashMap<String, String> = serde_json::from_str(&content)
        .unwrap_or_else(|_| std::collections::HashMap::new());

    Ok(config)
}

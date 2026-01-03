/*
 * main.rs - The entry point for our Tauri app (the Rust backend)
 * 
 * This file sets up the app and registers all the commands that
 * the frontend (React) can call. It also sets up the global hotkey.
 */

// this hides the console window on windows when we build for release
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod hotkey;
mod commands;

use hotkey::HotkeyManager;


// TAURI COMMANDS
// these are functions that the frontend can call using invoke()


// these are placeholder commands - we don't actually use them
// because audio recording happens in the browser now
#[tauri::command]
fn start_recording() -> Result<(), String> {
    println!("start_recording called");
    Ok(())
}

#[tauri::command]
fn stop_recording() -> Result<(), String> {
    println!("stop_recording called");
    Ok(())
}


// MAIN FUNCTION - where it all begins!

fn main() {
    tauri::Builder::default()
        // add the shell plugin (we might need it for some stuff)
        .plugin(tauri_plugin_shell::init())
        
        // register all the commands the frontend can call
        .invoke_handler(tauri::generate_handler![
            start_recording,
            stop_recording,
            commands::insert_text_at_cursor,  // pastes text at cursor in other apps
            commands::copy_to_clipboard,       // copies text to clipboard
            commands::save_segment,            // saves a transcript to file
            commands::load_segments,           // loads transcript history
            commands::save_api_key,            // saves deepgram api key
            commands::load_api_key,            // loads saved api key
        ])
        
        // setup runs when the app starts
        .setup(|app| {
            
            // HOTKEY SETUP
            // we set up Ctrl+Space as our global hotkey here
            
            let hotkey_manager = HotkeyManager::new()
                .map_err(|e| format!("Failed to initialize hotkey manager: {}", e))?;
            
            // start listening for hotkey events and emit them to frontend
            HotkeyManager::listen(app.handle().clone());
            
            // IMPORTANT: we use Box::leak here to keep the hotkey manager alive forever
            // normally rust would drop it when this function ends, but we need it to
            // keep working for the whole app lifetime. yes this is a memory leak but
            // it's intentional and only happens once
            Box::leak(Box::new(hotkey_manager));
            
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}


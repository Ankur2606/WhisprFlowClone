/*
 * hotkey.rs - Global hotkey handling
 * 
 * This is where we set up Ctrl+Space as our push-to-talk hotkey.
 * When you press it, we tell the frontend. When you release it, we tell it again.
 * The frontend then handles the actual recording stuff.
 */

use global_hotkey::{hotkey::{Code, HotKey, Modifiers}, GlobalHotKeyEvent, GlobalHotKeyManager};
use tauri::Emitter;

pub struct HotkeyManager {
    _manager: GlobalHotKeyManager,
    _hotkey: HotKey,
}

impl HotkeyManager {
    
    // CREATE THE HOTKEY MANAGER
    // this sets up Ctrl+Space as our global hotkey
    
    pub fn new() -> Result<Self, String> {
        let manager = GlobalHotKeyManager::new().map_err(|e| e.to_string())?;
        
        // HERE'S WHERE WE SET THE HOTKEY TO CTRL + SPACE
        // if you want to change it, modify these two lines
        let hotkey = HotKey::new(
            Some(Modifiers::CONTROL),  // the modifier key (Ctrl)
            Code::Space,                // the main key (Space)
        );

        println!("Registering hotkey: Ctrl+Space");
        
        // try to register the hotkey with windows/mac/linux
        match manager.register(hotkey) {
            Ok(_) => {
                println!("Hotkey registered successfully");
            },
            Err(e) => {
                let err_msg = e.to_string();
                println!("Hotkey registration error: {}", err_msg);
                // sometimes it says "already registered" if you restart the app
                // we just ignore that error
                if !err_msg.contains("already registerd") && !err_msg.contains("already registered") {
                    return Err(err_msg);
                }
                println!("Ignoring 'already registered' error");
            }
        }

        Ok(Self { _manager: manager, _hotkey: hotkey })
    }

    
    // START LISTENING FOR HOTKEY EVENTS
    // this runs in a separate thread and sends events to the frontend
    
    pub fn listen<R: tauri::Runtime>(app_handle: tauri::AppHandle<R>) {
        println!("Starting hotkey listener thread...");
        let receiver = GlobalHotKeyEvent::receiver();
        
        // spawn a new thread that just listens for hotkey events forever
        std::thread::spawn(move || {
            println!("Hotkey listener thread started, waiting for events...");
            loop {
                match receiver.recv() {
                    Ok(event) => {
                        println!("Hotkey event received! State: {:?}", event.state);
                        match event.state {
                            // user pressed Ctrl+Space - start recording!
                            global_hotkey::HotKeyState::Pressed => {
                                println!("Emitting hotkey-pressed event");
                                let _ = app_handle.emit("hotkey-pressed", ());
                            }
                            // user released Ctrl+Space - stop recording!
                            global_hotkey::HotKeyState::Released => {
                                println!("Emitting hotkey-released event");
                                let _ = app_handle.emit("hotkey-released", ());
                            }
                        }
                    }
                    Err(e) => {
                        println!("Error receiving hotkey event: {:?}", e);
                    }
                }
            }
        });
    }
}

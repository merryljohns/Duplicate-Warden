# Duplicate Warden

Duplicate Warden is a Chrome extension that detects and prevents duplicate file downloads, helping you keep your Downloads folder clean and clutter-free.

## Features

- Detects duplicate downloads using filename and file size  
- Automatically cancels duplicate downloads  
- Shows a notification with actions:
  - Open the existing file  
  - Download anyway  
- Works with common sources like WhatsApp Web  
- Removes canceled downloads from history for a cleaner experience  
- Auto-hiding notifications for minimal distraction  

## Installation

1. Clone or download this repository  
2. Open chrome://extensions in Chrome  
3. Enable Developer Mode  
4. Click "Load unpacked"  
5. Select the project folder  

## Tech Stack

- JavaScript  
- Chrome Extensions API  
- Chrome Downloads API  

## Future Improvements

- File hashing for more accurate duplicate detection  
- Extension popup dashboard with stats (duplicates prevented, storage saved)  
- Smarter detection across different file types and renamed files  
- User settings (auto-cancel toggle, notification preferences)  

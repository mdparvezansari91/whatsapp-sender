# Install
1. Unzip. Open chrome://extensions, enable Developer mode, Load unpacked, pick the folder.
2. Click the extension icon: WhatsApp Web opens in this window with the panel on top. Scan the QR code if asked. Keep that tab open while sending.

# Spreadsheet
Needs a phone column (with country code) and an opt-in column (yes/no). Optional attachment column: file names (separate with ;) matching files you uploaded.
Variables: {{company}} or {{name|there}}. A "message" column overrides the template for that contact.

# Test before real use (send only to your own numbers)
First login; existing session; one text; multiline and emoji; image with caption; PDF plus image; missing variable; invalid and duplicate numbers;
pause/resume; close the WhatsApp tab; go offline; restart Chrome mid-campaign; import a large sheet.

# Notes
- Automating WhatsApp Web is against WhatsApp's terms and can get the number banned.
- lib/xlsx is SheetJS 0.18.5 from npm, which has a known flaw with crafted files. Open only your own files, or replace it with the latest build from cdn.sheetjs.com.
- Sending uses @wppconnect/wa-js (license in lib/). A WhatsApp update can break it until a newer wa-js is copied into lib/.

# For everyone using it
Works for any business. Each computer has its own contacts, history and settings, and uses that person's own WhatsApp.
Message only people who agreed to hear from you. Each user's number carries its own ban risk.

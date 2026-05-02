# 🚀 MailCampaigner

MailCampaigner is a professional, portable email campaign tool designed for personal and business use. It allows you to manage contacts, set up SMTP profiles, create rich-text email campaigns with A/B testing, and track engagement (opens and clicks) in real-time—all from a single Windows executable.

## ✨ Features

- **Anti-Ban Engine**: Built-in randomized delays and daily/hourly SMTP limits to protect your email reputation.
- **Rich Text Editor**: Powered by TipTap for beautiful, professional email designs.
- **A/B Testing**: Test multiple subject lines to see which performs better.
- **Real-Time Tracking**: Monitor email opens and link clicks live on a dedicated analytics dashboard.
- **Portable**: Can be packaged into a single `.exe` file that runs on any Windows machine without needing Node.js installed.
- **Contact Management**: Import contacts via CSV with support for custom variables (`{{name}}`, `{{company}}`, etc.).
- **Email Verification**: Multi-layer verification (Syntax, DNS MX, and SMTP probe) to keep your list clean.

## 🛠️ Tech Stack

- **Frontend**: React, Vite, TypeScript, Vanilla CSS, Recharts.
- **Backend**: Node.js, Express, TypeScript, Better-SQLite3.
- **Email**: Nodemailer.
- **Packaging**: @yao-pkg/pkg.

---

## 💻 Local Setup (Development)

Follow these steps to run the project locally on your machine for development.

### 1. Prerequisites
- **Node.js** (v18 or higher recommended)
- **npm** (comes with Node.js)

### 2. Clone and Install
```bash
# Clone the repository
git clone <your-repo-url>
cd "Email Campaigns Project"

# Install dependencies for both frontend and backend
npm install
npm install --prefix frontend
npm install --prefix backend
```

### 3. Run the Development Servers
```bash
# This will start the backend (port 3001) and frontend (port 5173) concurrently
npm run dev
```
Open your browser to [http://localhost:5173](http://localhost:5173).

---

## 📦 Building the Portable Executable (.exe)

If you want to create a standalone version of the app that you can share or move to another PC:

```bash
# This command builds the frontend, compiles the backend, and generates the .exe
npm run build:exe
```
The final file will be located in the `release/` folder as `mail-campaigner-backend.exe`.

---

## 🌐 Public Tracking (Ngrok)

Since the app runs on `localhost`, email clients (like Gmail) cannot reach your tracking pixel. To enable tracking for real campaigns, use a tunnel:

1. Install **Ngrok**.
2. Run `ngrok http 3001`.
3. Copy the `https://...` URL provided by Ngrok.
4. Set an environment variable `PUBLIC_URL` to that URL before starting the app.

---

## 📝 License
MIT

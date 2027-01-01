# Noted - Secure Note-Taking Application

A secure, minimalist note-taking web application with end-to-end encryption, inspired by Google Keep.

## Features

- 🔐 **End-to-End Encryption**: Notes are encrypted on your device before being sent to the server
- 📝 **Google Keep-style UI**: Clean, grid-based note layout with color coding
- 🌙 **Multiple Dark Themes**: Choose from 5 beautiful dark mode themes
- 📤 **Secure Note Sharing**: Share notes with custom encryption keys
- ⏰ **Scheduled Deletion**: Set notes to auto-delete at a specific time
- 🔄 **Real-time Sync**: Changes sync instantly across devices via WebSocket

## Tech Stack

- **Backend**: NestJS, PostgreSQL, Prisma ORM
- **Frontend**: React, TypeScript, Vite, Tailwind CSS, shadcn/ui
- **Security**: Web Crypto API (AES-GCM encryption), JWT authentication

## Getting Started

### Prerequisites

- Node.js 18+
- Docker Desktop (for the local PostgreSQL container) or PostgreSQL 16+
- npm or yarn

### Installation

1. Clone the repository:
```bash
git clone <repo-url>
cd noted
```

2. Install dependencies:
```bash
npm run install:all
```

3. Configure the backend environment:
```bash
cd backend
cp .env.example .env
# Edit .env with the PostgreSQL connection string and JWT secret
```

4. Start PostgreSQL and apply the checked-in migration:
```bash
docker compose up -d postgres
cd backend
pnpm install
pnpm prisma:generate
pnpm prisma:migrate:deploy
```

5. Start the development servers:
```bash
# From root directory
npm run dev
```

The application will be available at:
- Frontend: http://localhost:5173
- Backend API: http://localhost:3001

## Architecture

### End-to-End Encryption Model

1. **User Encryption Key**: Each user provides a secret key on login
2. **Client-side Encryption**: Notes are encrypted using AES-GCM before being sent to the server
3. **Server Storage**: Only encrypted data is stored in the database
4. **Decryption**: Notes are decrypted only on the client device

The server **never** has access to plaintext note content.

### Note Sharing

When sharing a note:
1. A new share-specific encryption key is generated
2. The share key is different from the owner's personal key
3. Recipients need both the share link AND the share key to decrypt
4. Share the key securely (don't send it with the link!)

## API Endpoints

### Authentication
- `POST /api/auth/register` - Create account
- `POST /api/auth/login` - Login
- `GET /api/auth/me` - Get current user

### Notes
- `GET /api/notes` - List notes
- `GET /api/notes/archived` - List archived notes
- `POST /api/notes` - Create note
- `PUT /api/notes/:id` - Update note
- `DELETE /api/notes/:id` - Delete note
- `PATCH /api/notes/:id/pin` - Toggle pin
- `PATCH /api/notes/:id/archive` - Toggle archive

### Sharing
- `POST /api/share/notes/:id` - Create share link
- `GET /api/share/public/:shareId` - Get shared note
- `DELETE /api/share/notes/:id` - Remove share link

## Security Notes

⚠️ **Important**:
- Your encryption key is never stored - remember it!
- Using the wrong key shows empty/garbled notes
- Share keys should be transmitted securely (not in the same message as the link)
- Lost encryption keys = lost data (by design)

## License

MIT

# Encryption Salt Fix - Summary

## Problem
The encryption key derivation was generating a **new random salt** every time a user logged in, even when using the same password. This caused different encryption keys to be generated, making it impossible to decrypt previously encrypted notes.

### Root Cause
- In `auth-store.ts`, when no stored salt was found, `deriveKey(password)` was called without a salt parameter
- This generated a new random salt every session
- Different salt + same password = different encryption key
- Notes encrypted with key A couldn't be decrypted with key B

## Solution
Store the encryption key salt **per-user on the backend** so it persists across sessions and devices.

## Changes Made

### Backend Changes

1. **Updated Prisma Schema** (`backend/prisma/schema.prisma`)
   - Added `encryptionKeySalt String?` field to User model

2. **Updated Register DTO** (`backend/src/auth/dto/register.dto.ts`)
   - Added optional `encryptionKeySalt?: string` field

3. **Updated Auth Service** (`backend/src/auth/auth.service.ts`)
   - Modified `register()` to store `encryptionKeySalt` in database
   - Modified `login()` to return `encryptionKeySalt` in response
   - Both endpoints now return user object with salt

4. **Database Migration**
   - Ran `npx prisma generate` and `npx prisma db push`
   - Schema changes applied to MongoDB

### Frontend Changes

1. **Updated API** (`frontend/src/lib/api.ts`)
   - `authApi.register()` now accepts `encryptionKeySalt` parameter

2. **Updated RegisterPage** (`frontend/src/pages/RegisterPage.tsx`)
   - Generates random salt on registration
   - Sends salt to backend during user creation

3. **Updated Auth Store** (`frontend/src/stores/auth-store.ts`)
   - Added `encryptionKeySalt?: string` to User interface
   - Modified `initializeEncryptionKey()` to:
     - First check if user has salt from server (primary method)
     - Use server salt to derive encryption key consistently
     - Fall back to localStorage for backward compatibility

## How It Works Now

### Registration Flow
1. User enters password "12345678"
2. Frontend generates random salt: `Mj+AbIVahDt/Lvjawp845g==`
3. Salt is sent to backend and stored in User document
4. Frontend derives encryption key from password + salt
5. Key is used to encrypt notes

### Login Flow (Fixed!)
1. User logs in with password "12345678"
2. Backend returns user object **with stored salt**: `Mj+AbIVahDt/Lvjawp845g==`
3. Frontend uses **same salt** to derive encryption key
4. **Same password + same salt = same encryption key** ✅
5. Notes can now be decrypted correctly

## Testing Steps

1. **Clean Start**
   ```bash
   # Delete old database data
   docker compose down
   Remove-Item -Recurse -Force .\mongodb-data\*
   docker compose up -d
   docker exec -it mongo27019 mongosh --eval "rs.initiate()"
   ```

2. **Test Registration**
   - Register a new user
   - Create a note and encrypt it
   - Note the salt in developer console

3. **Test Login Persistence**
   - Logout
   - Login again with same credentials
   - Verify same salt is used (check console logs)
   - Verify notes can be decrypted correctly

4. **Verify Database**
   ```bash
   docker exec -it mongo27019 mongosh
   use noted
   db.users.find().pretty()
   ```
   - Confirm `encryptionKeySalt` field exists and has value

## Important Notes

⚠️ **Existing Users**
- Old users (created before this fix) won't have `encryptionKeySalt` in database
- They will need to re-register or you'll need a migration script
- Consider adding an "update profile" endpoint to set salt for existing users

🔐 **Security**
- Salt is not secret and can be stored in database
- Salt's purpose is to prevent rainbow table attacks
- Each user gets a unique salt, making attacks harder

## Next Steps

1. Restart backend: `npm run dev` (from backend folder)
2. Restart frontend: `npm run dev` (from frontend folder)
3. Test with a fresh user registration
4. Verify encryption/decryption works across sessions

## Verification Commands

```powershell
# Check Mongo status
docker compose ps

# Check backend is running
cd backend
npm run dev

# Check frontend is running
cd frontend
npm run dev
```

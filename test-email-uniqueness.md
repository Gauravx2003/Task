# Email Uniqueness Test Guide

## Testing Email Uniqueness in Auth System

### 1. First User Registration
```bash
curl -X POST http://localhost:8080/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "username": "john_doe",
    "password": "password123",
    "email": "john@example.com"
  }'
```
**Expected Response:** `200 OK` with JWT token

### 2. Second User with Different Email
```bash
curl -X POST http://localhost:8080/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "username": "jane_smith",
    "password": "password456",
    "email": "jane@example.com"
  }'
```
**Expected Response:** `200 OK` with JWT token

### 3. Third User with Existing Email (Should Fail)
```bash
curl -X POST http://localhost:8080/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "username": "bob_wilson",
    "password": "password789",
    "email": "john@example.com"
  }'
```
**Expected Response:** `409 Conflict` with error message

### 3b. User with Duplicate Username (Should Fail)
```bash
curl -X POST http://localhost:8080/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "username": "john_doe",
    "password": "password789",
    "email": "bob@example.com"
  }'
```
**Expected Response:** `409 Conflict` with error message

### 4. Update Email for Existing User
```bash
# First get a token for jane_smith
TOKEN="your-jwt-token-here"

curl -X POST http://localhost:8080/auth/update-email \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "jane.new@example.com"
  }'
```
**Expected Response:** `200 OK` with success message

### 5. Update Email to Already Used Email (Should Fail)
```bash
curl -X POST http://localhost:8080/auth/update-email \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "john@example.com"
  }'
```
**Expected Response:** `409 Conflict` with error message

## Error Response Examples

### 409 Conflict - Email Already Exists
```json
{
  "error": "Email is already registered with another account"
}
```

### 409 Conflict - Username Already Taken
```json
{
  "error": "Username is already taken"
}
```

## Database Constraints

The system enforces email uniqueness at two levels:
1. **Application Level**: Pre-checks before database operations
2. **Database Level**: Prisma schema enforces unique constraint on email field

This ensures data integrity even if multiple requests are processed simultaneously.

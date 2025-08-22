# Mock Authentication Test Guide

## Testing Mock Authentication System

### 1. First User Login (Creates User)
```bash
curl -X POST http://localhost:8080/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "username": "john_doe",
    "password": "password123",
    "email": "john@example.com"
  }'
```
**Expected Response:** `200 OK` with JWT token

### 2. Second User Login (Creates User)
```bash
curl -X POST http://localhost:8080/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "username": "jane_smith",
    "password": "password456",
    "email": "jane@example.com"
  }'
```
**Expected Response:** `200 OK` with JWT token

### 3. Login with Same Username (Returns Existing User)
```bash
curl -X POST http://localhost:8080/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "username": "john_doe",
    "password": "any_password",
    "email": "john.new@example.com"
  }'
```
**Expected Response:** `200 OK` with JWT token (updates email if provided)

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

### 5. Update Email for Existing User
```bash
curl -X POST http://localhost:8080/auth/update-email \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "jane.new@example.com"
  }'
```
**Expected Response:** `200 OK` with success message

## Mock Authentication Behavior

The system follows these rules:
1. **Accepts any username/password combination**
2. **Creates new user if username doesn't exist**
3. **Returns existing user if username exists**
4. **Updates email if provided and user doesn't have one**
5. **Always returns a valid JWT token**

## Error Response Examples

### 400 Bad Request - Invalid Data
```json
{
  "error": "Invalid request data"
}
```

### 500 Internal Server Error
```json
{
  "error": "Login failed"
}
```

## Database Behavior

- Users are created automatically on first login
- Username is used as the unique identifier
- Email is optional and can be updated later
- No password validation (mock authentication)

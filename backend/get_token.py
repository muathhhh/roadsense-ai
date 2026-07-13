# سكربت اختبار — يجيب Firebase ID Token
# تشغيل: python get_token.py

import json
import urllib.request

# Firebase Console → ⚙️ Project settings → General → Web API Key
API_KEY = "AIzaSyBV4NehlZHxE8L9wFXx3643gKugghjGNlY"
EMAIL = "moathmc289@gmail.com"
PASSWORD = "Aa123456@"

url = f"https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key={API_KEY}"
payload = json.dumps({"email": EMAIL, "password": PASSWORD, "returnSecureToken": True}).encode()

req = urllib.request.Request(url, data=payload, headers={"Content-Type": "application/json"})
with urllib.request.urlopen(req) as res:
    data = json.loads(res.read())

print("\n=== انسخ التوكن ===\n")
print(data["idToken"])
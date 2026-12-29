export default { id: 'fastapi', category: 'Code', name: 'FastAPI', about: 'A web API in Python', code: "from fastapi import FastAPI\n\napp = FastAPI()\n\n@app.get('/')\ndef hello():\n  return {'hello':\n          'world'}", files: {
    'main.py': 'from fastapi import FastAPI\n\napp = FastAPI(title="My API")\n\n\n@app.get("/")\ndef hello(name: str = "world"):\n    return {"hello": name}\n',
    'requirements.txt': 'fastapi\nuvicorn\n',
  } };

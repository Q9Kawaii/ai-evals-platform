import os

# Tests must not depend on a developer's backend/.env: real env vars win over the file.
os.environ["ALLOW_LOCAL_TARGETS"] = "false"
os.environ["ENV"] = "test"
os.environ["DEMO_GEMINI_KEY"] = ""
os.environ["SUPABASE_URL"] = ""
os.environ["SUPABASE_SERVICE_ROLE_KEY"] = ""
os.environ["SUPABASE_JWT_SECRET"] = ""

import pytest
from fastapi.testclient import TestClient

from app.main import create_app


@pytest.fixture
def client() -> TestClient:
    return TestClient(create_app())

"""Database connection helper."""
import psycopg2
from psycopg2.extras import RealDictCursor

from config import DATABASE_URL
from utils.logger import get_logger

logger = get_logger(__name__)


def get_db_connection():
    """Return a new database connection."""
    return psycopg2.connect(DATABASE_URL, cursor_factory=RealDictCursor)


def test_connection():
    """Test database connectivity."""
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT 1")
        conn.close()
    except Exception as e:
        logger.error("Database connection failed: %s", e)
        raise

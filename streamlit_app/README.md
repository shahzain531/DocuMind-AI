# DocuMind AI (Streamlit Edition)

Deploy this folder directly to **Streamlit Community Cloud**.

## Local Run

```bash
pip install -r requirements.txt
export GEMINI_API_KEY="your-gemini-api-key"
streamlit run app.py
```

## Streamlit Community Cloud Setup

1. Push the `streamlit_app/` folder (or copy its files to your repo root).
2. In Streamlit Community Cloud, set the main file path to `app.py`.
3. In **Settings → Secrets**, add:
   ```toml
   GEMINI_API_KEY = "your-gemini-api-key"
   ```
4. Deploy.

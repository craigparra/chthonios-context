# The chthonios eval service (services/eval/README.md). Deterministic: no model, no outbound calls but chthonios.
FROM python:3.12-slim
WORKDIR /app
COPY pyproject.toml ./
COPY eval_service ./eval_service
RUN pip install --no-cache-dir . && useradd --system --uid 10001 eval
USER eval
ENV CHTHONIOS_BASE=http://chthonios:8080/iac EVAL_DEBOUNCE_SECONDS=2
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=3s CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/health', timeout=2)"
CMD ["uvicorn", "eval_service.app:build", "--factory", "--host", "0.0.0.0", "--port", "8000"]

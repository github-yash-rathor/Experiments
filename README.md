# Experiments

This repository contains various experimental projects and setups.

## Projects

### N8N AI Stack
Docker-based setup with N8N workflow automation, Ollama for local AI models, and Open WebUI for chat interface.

**Quick Start:**
```bash
cd N8N
docker-compose up -d
```

**Access:**
- N8N: `http://localhost:5677` (admin/changeme)
- Open WebUI: `http://localhost:3000`
- Ollama API: `http://localhost:11434` or `http://ollama:11434`

**Services:**
- **N8N**: Workflow automation (port 5677)
- **Ollama**: Local AI models (port 11434)
- **Open WebUI**: AI chat interface (port 3000)
- **AnythingLLM**: Alternative chat interface (port 3001)
- **LibreChat**: Another chat interface (port 3002)
- **Chatbot UI**: Simple chat interface (port 3003)

**Requirements:**
- Docker & Docker Compose
- 4GB+ RAM recommended
- Ports 5677, 3000-3003, 11434 available

**Model Management:**
```bash
# List models
docker exec ollama ollama list

# Install models
docker exec ollama ollama pull llama3.2:3b
docker exec ollama ollama pull tinyllama:1.1b

# Remove models
docker exec ollama ollama rm model_name
```

**Popular Models:**
- `tinyllama:1.1b` (637MB) - Fastest
- `llama3.2:1b` (1.3GB) - Fast
- `llama3.2:3b` (2.0GB) - Balanced
- `llama3.1:8b` (4.7GB) - High quality

**Troubleshooting:**
```bash
# View logs
docker-compose logs -f

# Reset everything
docker-compose down
rm -rf n8n-data
docker-compose up -d
```

For detailed setup instructions, see [N8N/README.md](N8N/README.md).

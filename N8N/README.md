# N8N AI Stack Setup

Docker-based setup with N8N workflow automation, Ollama for local AI models, and multiple chat interfaces.

## Quick Start

```bash
cd N8N
docker-compose up -d
```

**Access URLs:**
- N8N: `http://localhost:5677` (admin/changeme)
- Open WebUI: `http://localhost:3000`
- AnythingLLM: `http://localhost:3001`
- LibreChat: `http://localhost:3002`
- Chatbot UI: `http://localhost:3003`
- Ollama API: `http://localhost:11434`

## Services

| Service | Port | Purpose |
|---------|------|---------|
| N8N | 5677 | Workflow automation |
| Open WebUI | 3000 | AI chat interface |
| AnythingLLM | 3001 | Alternative chat interface |
| LibreChat | 3002 | Another chat interface |
| Chatbot UI | 3003 | Simple chat interface |
| Ollama | 11434 | AI model API |

## Model Management

### Install Models
```bash
# Fast models
docker exec ollama ollama pull tinyllama:1.1b    # 637MB - Fastest
docker exec ollama ollama pull llama3.2:1b       # 1.3GB - Fast

# Balanced models
docker exec ollama ollama pull llama3.2:3b       # 2.0GB - Recommended
docker exec ollama ollama pull gemma:2b          # 1.6GB - Google's model

# High-quality models
docker exec ollama ollama pull llama3.1:8b       # 4.7GB - High quality
docker exec ollama ollama pull mistral:7b        # 4.1GB - Excellent performance
```

### Model Commands
```bash
# List installed models
docker exec ollama ollama list

# Remove a model
docker exec ollama ollama rm model_name

# Test a model
docker exec ollama ollama run llama3.2:3b
```

## N8N Workflow Integration

### HTTP Request Node Configuration
- **URL**: `http://ollama:11434/api/generate`
- **Method**: `POST`
- **Headers**: `Content-Type: application/json`
- **Body**:
```json
{
  "model": "llama3.2:3b",
  "prompt": "={{ $json.chatInput }}",
  "stream": "{{ false }}"
}
```

### Response Processing
```javascript
const response = $input.first().json;
return {
  success: true,
  message: response.response.trim(),
  model: response.model,
  timestamp: new Date().toISOString()
};
```

## Performance Requirements

| Model Size | RAM Required | Best For |
|------------|--------------|----------|
| 1B-2B | 2-3GB | Fast responses, testing |
| 3B-4B | 4-5GB | Balanced performance |
| 6B-7B | 6-8GB | High quality |
| 8B+ | 10GB+ | Best quality |

## Troubleshooting

### Common Issues
- **Port conflicts**: Modify port mappings in `docker-compose.yaml`
- **Permission issues**: Ensure Docker has access to `n8n-data` directory
- **Container won't start**: Check logs with `docker-compose logs -f`

### Reset Everything
```bash
docker-compose down
rm -rf n8n-data
docker-compose up -d
```

## Security

⚠️ **Change default password**: Update `changeme` in production
- Go to N8N Settings → User Management
- Use environment variables for sensitive data
- Regular backups of `n8n-data` directory

## File Structure

```
N8N/
├── docker-compose.yaml    # Service configuration
├── n8n-data/             # N8N persistent data
│   ├── database.sqlite   # Workflow database
│   └── config/           # Configuration files
└── README.md             # This file
```

## Resources

- [N8N Documentation](https://docs.n8n.io/)
- [Ollama Documentation](https://ollama.ai/docs)
- [Open WebUI Documentation](https://docs.openwebui.com/)
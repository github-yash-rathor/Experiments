# N8N Workflow Automation & AI Stack Setup

This folder contains a comprehensive Docker-based setup that includes N8N for workflow automation, Ollama for local AI models, and Open WebUI for AI chat interface.

## What is N8N?

N8N is a powerful workflow automation tool that allows you to connect different services and automate tasks without coding. It provides a visual interface to create workflows by connecting nodes that represent different services, APIs, and data transformations.

## Setup Overview

This setup uses Docker Compose to run a complete AI and automation stack with three main services:

### Services Included

#### 1. N8N (Workflow Automation)
- **Container Name**: `my_n8n`
- **Port Mapping**: `5678:5678` (Access at `http://localhost:5677`)
- **Authentication**: Basic Auth enabled
    - Username: `admin`
    - Password: `changeme` (⚠️ **Change this in production!**)
- **Timezone**: America/New_York
- **Data Persistence**: All N8N data is stored in the `./n8n-data` directory

#### 2. Ollama (Local AI Models)
- **Container Name**: `ollama`
- **Port Mapping**: `11434:11434` (API at `http://localhost:11434`)
- **Purpose**: Run large language models locally
- **Data Persistence**: Models stored in Docker volume `ollama`
- **Auto-install**: Commented commands available to auto-install models (llama3.2:3b, llama3.2:1b)

#### 3. Open WebUI (AI Chat Interface)
- **Container Name**: `openwebui`
- **Port Mapping**: `3000:8080` (Access at `http://localhost:3000`)
- **Purpose**: Web-based chat interface for AI models
- **Dependencies**: Requires Ollama service
- **Data Persistence**: Chat history stored in Docker volume `openwebui`

### File Structure

```
N8N/
├── docker-compose.yaml    # Docker Compose configuration for all services
├── n8n-data/             # N8N persistent data directory
│   ├── binaryData/       # Binary files and attachments
│   ├── config/           # N8N configuration files
│   ├── database.sqlite   # N8N database
│   ├── git/              # Git integration data
│   ├── nodes/            # Custom nodes and packages
│   └── ssh/              # SSH keys and configurations
└── README.md             # This file

# Docker Volumes (managed by Docker)
├── ollama/               # Ollama models and data
└── openwebui/           # Open WebUI chat history and settings
```

## Getting Started

### Prerequisites

- Docker and Docker Compose installed on your system
- Ports 5677, 3000, and 11434 available on your machine
- At least 4GB RAM recommended for AI models

### Running the Complete Stack

1. **Start all services**:
   ```bash
   cd N8N
   docker-compose up -d
   ```

2. **Access the services**:
    - **N8N**: `http://localhost:5677` (Username: admin, Password: changeme)
    - **Open WebUI**: `http://localhost:3000` (AI chat interface)
    - **Ollama API**: `http://localhost:11434` (AI model API)

3. **Stop all services**:
   ```bash
   docker-compose down
   ```

### First Steps with AI Models

1. **Install AI Models** (Optional - uncomment in docker-compose.yaml):
   ```bash
   # Models will auto-install if you uncomment the command section
   # Or manually pull models:
   docker exec ollama ollama pull llama3.2:3b
   docker exec ollama ollama pull llama3.2:1b
   ```

2. **Access Open WebUI**:
    - Go to `http://localhost:3000`
    - Create an account or login
    - Select available models from the dropdown
    - Start chatting with AI models

### First Steps

1. **Change the default password**:
    - Go to Settings → User Management
    - Update the admin password to something secure

2. **Explore the interface**:
    - Create your first workflow by clicking "New workflow"
    - Drag and drop nodes to build your automation
    - Use the "Execute Workflow" button to test your workflows

## Common Use Cases

### N8N Workflow Automation
- **API Integrations**: Connect different services and APIs
- **Data Processing**: Transform and move data between systems
- **Notifications**: Send alerts and notifications based on triggers
- **File Operations**: Automate file processing and management
- **Database Operations**: Sync data between different databases
- **Social Media**: Automate posting and monitoring across platforms

### AI Integration Capabilities
- **AI-Powered Workflows**: Use Ollama models in N8N workflows for intelligent automation
- **Content Generation**: Automate content creation using local AI models
- **Data Analysis**: Process and analyze data with AI assistance
- **Chat Interface**: Interactive AI conversations through Open WebUI
- **Model Management**: Run multiple AI models locally without external dependencies
- **Privacy-First AI**: All AI processing happens locally on your infrastructure

## Data Persistence

All your workflows, credentials, and settings are stored in the `n8n-data` directory. This means:
- Your data persists between container restarts
- You can backup your entire N8N setup by copying the `n8n-data` folder
- The database (`database.sqlite`) contains all your workflow definitions and execution history

## Security Considerations

⚠️ **Important Security Notes**:

1. **Change Default Credentials**: The default password `changeme` should be changed immediately
2. **Network Security**: Consider using a reverse proxy (nginx, traefik) for production deployments
3. **Environment Variables**: Store sensitive credentials as environment variables, not in workflows
4. **Backup**: Regularly backup the `n8n-data` directory

## Customization

### Adding Custom Nodes

Custom nodes can be added to the `n8n-data/nodes/` directory. The `package.json` file in this directory manages custom node dependencies.

### Environment Variables

You can modify the `docker-compose.yaml` file to add additional environment variables:

```yaml
environment:
  - N8N_BASIC_AUTH_ACTIVE=true
  - N8N_BASIC_AUTH_USER=admin
  - N8N_BASIC_AUTH_PASSWORD=your_secure_password
  - N8N_HOST=your-domain.com
  - N8N_PORT=5678
  - N8N_PROTOCOL=https
  - WEBHOOK_URL=https://your-domain.com/
```

## Troubleshooting

### Common Issues

1. **Port Already in Use**: If port 5677 is already in use, modify the port mapping in `docker-compose.yaml`
2. **Permission Issues**: Ensure Docker has proper permissions to access the `n8n-data` directory
3. **Container Won't Start**: Check Docker logs with `docker-compose logs n8n`

### Logs

View N8N logs:
```bash
docker-compose logs -f n8n
```

### Reset Everything

To start fresh (⚠️ **This will delete all your workflows and data**):
```bash
docker-compose down
rm -rf n8n-data
docker-compose up -d
```

## Managing AI Models

### Adding New Models

#### Method 1: Using Docker Exec (Recommended)
```bash
# Pull a specific model
docker exec ollama ollama pull llama3.2:3b

# Pull other popular models
docker exec ollama ollama pull codellama:7b
docker exec ollama ollama pull mistral:7b
docker exec ollama ollama pull phi3:3.8b
docker exec ollama ollama pull gemma:2b
```
# Install different models
docker exec ollama ollama pull llama3.2:3b      # Balanced performance (2GB)
docker exec ollama ollama pull llama3.2:1b      # Smaller, faster (1.3GB)
docker exec ollama ollama pull llama3.1:8b      # Larger, more capable (4.7GB)
docker exec ollama ollama pull codellama:7b     # Code-focused model (3.8GB)
docker exec ollama ollama pull mistral:7b       # Alternative model (4.1GB)
docker exec ollama ollama pull gemma:2b         # Google's model (1.6GB)

# Additional popular models
docker exec ollama ollama pull phi3:3.8b        # Microsoft's efficient model (2.3GB)
docker exec ollama ollama pull qwen2.5:7b       # Alibaba's high-quality model (4.4GB)
docker exec ollama ollama pull neural-chat:7b   # Intel's conversational model (4.1GB)
docker exec ollama ollama pull solar:10.7b      # Upstage's efficient model (6.1GB)
docker exec ollama ollama pull deepseek-coder:6.7b # Code generation specialist (3.8GB)
docker exec ollama ollama pull yi:6b            # 01.AI's multilingual model (3.7GB)


| Model	              | Size	  | Best For	                    | Command                                            |
|---------------------|--------|------------------------------|----------------------------------------------------|
| llama3.2:1b	        | 1.3GB	 | Fast responses, basic tasks	 | docker exec ollama ollama pull llama3.2:1b         |
| llama3.2:3b	        | 2.0GB	 | Balanced performance	        | docker exec ollama ollama pull llama3.2:3b         |
| llama3.1:8b	        | 4.7GB	 | High-quality responses	      | docker exec ollama ollama pull llama3.1:8b         |
| codellama:7b	       | 3.8GB	 | Programming & code	          | docker exec ollama ollama pull codellama:7b        |
| mistral:7b	         | 4.1GB	 | General purpose	             | docker exec ollama ollama pull mistral:7b          |
| gemma:2b	           | 1.6GB	 | Lightweight alternative	     | docker exec ollama ollama pull gemma:2b            |
| phi3:3.8b	          | 2.3GB	 | Microsoft's efficient model	 | docker exec ollama ollama pull phi3:3.8b           |
| qwen2.5:7b	         | 4.4GB	 | Alibaba's high-quality	      | docker exec ollama ollama pull qwen2.5:7b          |
| neural-chat:7b	     | 4.1GB	 | Intel's conversational	      | docker exec ollama ollama pull neural-chat:7b      |
| solar:10.7b	        | 6.1GB	 | Upstage's efficient model	   | docker exec ollama ollama pull solar:10.7b         |
| deepseek-coder:6.7b | 3.8GB	 | Code generation specialist	  | docker exec ollama ollama pull deepseek-coder:6.7b |
| yi:6b	              | 3.7GB	 | 01.AI's multilingual	        | docker exec ollama ollama pull yi:6b               |

### Popular Model Recommendations

#### Lightweight Models (Good for testing)
- `llama3.2:1b` - Very fast, good for simple tasks (1.3GB)
- `gemma:2b` - Google's compact model (1.6GB)
- `phi3:3.8b` - Microsoft's efficient model (2.3GB)

#### Balanced Models (Recommended)
- `llama3.2:3b` - Good balance of speed and capability (2.0GB)
- `mistral:7b` - Excellent performance for most tasks (4.1GB)
- `neural-chat:7b` - Intel's conversational model (4.1GB)
- `yi:6b` - 01.AI's multilingual model (3.7GB)

#### Specialized Models
- `codellama:7b` - Specialized for coding tasks (3.8GB)
- `deepseek-coder:6.7b` - Advanced code generation (3.8GB)

#### High-Performance Models (Require more RAM)
- `llama3.1:8b` - Previous generation, still excellent (4.7GB)
- `qwen2.5:7b` - Alibaba's high-quality model (4.4GB)
- `solar:10.7b` - Upstage's efficient model (6.1GB)

### Model Management Commands

```bash
# List installed models
docker exec ollama ollama list

# Remove a model
docker exec ollama ollama rm model_name

# Show model information
docker exec ollama ollama show llama3.2:3b

# Run a model directly (for testing)
docker exec ollama ollama run llama3.2:3b
```

### Model Storage and Persistence

- **Storage Location**: Models are stored in the Docker volume `ollama`
- **Persistence**: Models persist between container restarts
- **Backup**: To backup models, copy the Docker volume
- **Size**: Models range from 1GB (1B parameters) to 8GB+ (8B parameters)

### Using Models in Open WebUI

1. **Access Open WebUI**: Go to `http://localhost:3000`
2. **Select Model**: Use the dropdown in the chat interface
3. **Available Models**: Only shows models that are currently pulled
4. **Model Switching**: You can switch between models during conversations

### Using Models in N8N Workflows

1. **HTTP Request Node**: Make API calls to `http://ollama:11434/api/generate`
2. **Example Payload**:
   ```json
   {
     "model": "llama3.2:3b",
     "prompt": "Your prompt here",
     "stream": false
   }
   ```
3. **Response Processing**: Parse the JSON response for generated text

### Performance Tips

- **RAM Requirements**:
    - 1B-2B models: 2-3GB RAM (llama3.2:1b, gemma:2b)
    - 3B-4B models: 4-5GB RAM (llama3.2:3b, phi3:3.8b)
    - 6B-7B models: 6-8GB RAM (codellama:7b, mistral:7b, qwen2.5:7b)
    - 8B+ models: 10GB+ RAM (llama3.1:8b, solar:10.7b)
- **GPU Acceleration**: Ollama automatically uses GPU if available
- **Model Loading**: First request to a model takes longer (loading time)
- **Concurrent Requests**: Multiple models can run simultaneously
- **Model Selection**: Start with smaller models for testing, upgrade based on needs

## Resources

- [N8N Official Documentation](https://docs.n8n.io/)
- [N8N Community Forum](https://community.n8n.io/)
- [N8N GitHub Repository](https://github.com/n8n-io/n8n)
- [Docker Hub N8N Image](https://hub.docker.com/r/n8nio/n8n)
- [Ollama Official Documentation](https://ollama.ai/docs)
- [Ollama Model Library](https://ollama.ai/library)
- [Open WebUI Documentation](https://docs.openwebui.com/)

## Support

For issues specific to this setup, check the troubleshooting section above. For N8N-specific questions, refer to the official documentation or community forum.

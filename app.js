class LLMAgent {
    constructor() {
        this.conversation = [];
        this.llmConfig = null;
        this.isProcessing = false;
        
        // Available tools for the LLM
        this.tools = [
            {
                type: "function",
                function: {
                    name: "google_search",
                    description: "Search the web using Google Custom Search API. Returns search results with titles, snippets, and links.",
                    parameters: {
                        type: "object",
                        properties: {
                            query: {
                                type: "string",
                                description: "The search query to execute"
                            }
                        },
                        required: ["query"]
                    }
                }
            },
            {
                type: "function", 
                function: {
                    name: "ai_pipe_query",
                    description: "Make an additional LLM query using AI Pipe. Useful for specialized tasks or different model capabilities.",
                    parameters: {
                        type: "object",
                        properties: {
                            prompt: {
                                type: "string",
                                description: "The prompt to send to the LLM"
                            },
                            model: {
                                type: "string",
                                description: "Optional model to use (e.g. 'openai/gpt-4o-mini'). Defaults to gpt-4o-mini.",
                                default: "openai/gpt-4o-mini"
                            }
                        },
                        required: ["prompt"]
                    }
                }
            },
            {
                type: "function",
                function: {
                    name: "execute_javascript", 
                    description: "Execute JavaScript code and return the result. Useful for calculations, data processing, and demonstrations.",
                    parameters: {
                        type: "object",
                        properties: {
                            code: {
                                type: "string",
                                description: "The JavaScript code to execute"
                            }
                        },
                        required: ["code"]
                    }
                }
            }
        ];

        this.init();
    }

    init() {
        this.setupUI();
        this.setupEventListeners();
        this.setupModal();
    }

    setupUI() {
        this.chatMessages = document.getElementById('chatMessages');
        this.userInput = document.getElementById('userInput');
        this.sendButton = document.getElementById('sendButton');
        this.loadingIndicator = document.getElementById('loadingIndicator');
        this.loadingText = document.getElementById('loadingText');
        this.chatForm = document.getElementById('chatForm');
        this.modelStatus = document.getElementById('modelStatus');
    }

    setupModal() {
        this.modal = new bootstrap.Modal(document.getElementById('modelModal'));
        
        const llmProviderDiv = document.getElementById('llmProvider');
        llmProviderDiv.innerHTML = `
            <div class="mb-3">
                <label for="providerSelect" class="form-label">Provider</label>
                <select class="form-control" id="providerSelect">
                    <option value="">Select a provider...</option>
                    <option value="openai">OpenAI</option>
                    <option value="anthropic">Anthropic</option>
                </select>
            </div>
            <div class="mb-3">
                <label for="modelSelect" class="form-label">Model</label>
                <select class="form-control" id="modelSelect">
                    <option value="">Select a model...</option>
                </select>
            </div>
            <div class="mb-3">
                <label for="apiKeyInput" class="form-label">API Key</label>
                <input type="password" class="form-control" id="apiKeyInput" placeholder="Enter your API key">
            </div>
        `;

        const providerSelect = document.getElementById('providerSelect');
        const modelSelect = document.getElementById('modelSelect');
        
        const modelOptions = {
            openai: ['gpt-4o', 'gpt-4o-mini', 'gpt-3.5-turbo'],
            anthropic: ['claude-3-5-sonnet-20240620', 'claude-3-haiku-20240307'],
        };

        providerSelect.addEventListener('change', (e) => {
            const provider = e.target.value;
            modelSelect.innerHTML = '<option value="">Select a model...</option>';
            
            if (provider && modelOptions[provider]) {
                modelOptions[provider].forEach(model => {
                    const option = document.createElement('option');
                    option.value = model;
                    option.textContent = model;
                    modelSelect.appendChild(option);
                });
            }
        });

        this.addMessage('system', `
            <p class="mb-1"><strong>🤖 LLM Agent Ready</strong></p>
            <p class="mb-0">Configure your model to start chatting. I can help you with:</p>
            <ul class="list-unstyled mt-2 mb-0">
                <li><strong>🔍 Web Search</strong> - Search Google for information</li>
                <li><strong>🧠 AI Pipe</strong> - Additional LLM queries for specialized tasks</li>
                <li><strong>💻 Code Execution</strong> - Run JavaScript code safely</li>
            </ul>
        `);
    }

    setupEventListeners() {
        document.getElementById('configureModel').addEventListener('click', () => {
            this.modal.show();
        });

        document.getElementById('saveModel').addEventListener('click', () => {
            this.saveModelConfig();
        });

        this.chatForm.addEventListener('submit', (e) => {
            e.preventDefault();
            this.handleUserInput();
        });

        this.userInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                this.handleUserInput();
            }
        });

        this.userInput.addEventListener('input', () => {
            this.userInput.style.height = 'auto';
            this.userInput.style.height = (this.userInput.scrollHeight) + 'px';
        });
    }

    saveModelConfig() {
        const provider = document.getElementById('providerSelect').value;
        const model = document.getElementById('modelSelect').value;
        const apiKey = document.getElementById('apiKeyInput').value;

        if (!provider || !model || !apiKey) {
            this.showError('Please fill in all required fields (Provider, Model, and API Key).');
            return;
        }

        this.llmConfig = {
            provider,
            model,
            apiKey
        };

        this.modal.hide();
        this.enableInput();
        
        this.updateModelStatus(provider, model);
        this.addMessage('system', `✅ Model configured: <strong>${provider}/${model}</strong>. You can now start chatting!`);
    }

    updateModelStatus(provider, model) {
        this.modelStatus.classList.remove('d-none');
        this.modelStatus.classList.add('d-flex');
        this.modelStatus.querySelector('.model-name').textContent = `${provider}/${model}`;
        this.modelStatus.querySelector('.status-indicator').classList.add('active');
    }

    enableInput() {
        if (this.llmConfig) {
            this.userInput.disabled = false;
            this.sendButton.disabled = false;
            this.userInput.placeholder = "Ask me anything... I can search, code, and think!";
            this.userInput.focus();
        }
    }

    async handleUserInput() {
        const message = this.userInput.value.trim();
        if (!message || this.isProcessing) return;

        if (!this.llmConfig) {
            this.showError('Please configure your LLM model first.');
            return;
        }

        this.userInput.value = '';
        this.userInput.style.height = 'auto';
        
        this.addMessage('user', message);
        this.conversation.push({ role: 'user', content: message });

        await this.agentLoop();
    }

    async agentLoop() {
        this.isProcessing = true;
        this.showLoading('Agent is thinking...');

        try {
            while (true) {
                const response = await this.callLLM();
                
                if (response.content) {
                    this.addMessage('agent', response.content);
                }

                if (response.tool_calls && response.tool_calls.length > 0) {
                    for (const toolCall of response.tool_calls) {
                        await this.handleToolCall(toolCall);
                    }
                } else {
                    break;
                }
            }
        } catch (error) {
            console.error('Agent loop error:', error);
            this.showError('An error occurred: ' + error.message);
        } finally {
            this.hideLoading();
            this.isProcessing = false;
        }
    }

    async callLLM() {
        if (!this.llmConfig) {
            throw new Error('LLM not configured');
        }

        let apiUrl, headers;
        
        switch (this.llmConfig.provider) {
            case 'openai':
                apiUrl = 'https://api.openai.com/v1/chat/completions';
                headers = {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${this.llmConfig.apiKey}`
                };
                break;
            case 'anthropic':
                apiUrl = 'https://api.anthropic.com/v1/messages';
                headers = {
                    'Content-Type': 'application/json',
                    'x-api-key': this.llmConfig.apiKey,
                    'anthropic-version': '2023-06-01'
                };
                break;
            default:
                throw new Error(`Unsupported provider: ${this.llmConfig.provider}`);
        }

        const response = await fetch(apiUrl, {
            method: 'POST',
            headers: headers,
            body: JSON.stringify({
                model: this.llmConfig.model,
                messages: this.conversation,
                tools: this.tools,
                tool_choice: 'auto',
                max_tokens: this.llmConfig.provider === 'anthropic' ? 4000 : undefined
            })
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`LLM API error: ${response.status} ${response.statusText} - ${errorText}`);
        }

        const data = await response.json();
        const message = this.llmConfig.provider === 'anthropic' 
            ? this.formatAnthropicResponse(data)
            : data.choices[0].message;

        this.conversation.push(message);

        return message;
    }

    formatAnthropicResponse(data) {
        const content = data.content[0];
        return {
            role: 'assistant',
            content: content.type === 'text' ? content.text : null,
            tool_calls: data.content.filter(c => c.type === 'tool_use').map(tool => ({
                id: tool.id,
                type: 'function',
                function: {
                    name: tool.name,
                    arguments: JSON.stringify(tool.input)
                }
            }))
        };
    }

    async handleToolCall(toolCall) {
        const { name, arguments: args } = toolCall.function;
        const parsedArgs = JSON.parse(args);

        this.showLoading(`Executing ${name}...`);

        let result;
        try {
            switch (name) {
                case 'google_search':
                    result = await this.googleSearch(parsedArgs.query);
                    break;
                case 'ai_pipe_query':
                    result = await this.aiPipeQuery(parsedArgs.prompt, parsedArgs.model);
                    break;
                case 'execute_javascript':
                    result = await this.executeJavaScript(parsedArgs.code);
                    break;
                default:
                    result = { error: `Unknown tool: ${name}` };
            }

            this.displayToolResult(name, parsedArgs, result);

            this.conversation.push({
                role: 'tool',
                tool_call_id: toolCall.id,
                content: JSON.stringify(result)
            });

        } catch (error) {
            console.error(`Tool execution error for ${name}:`, error);
            const errorResult = { error: error.message };
            this.displayToolResult(name, parsedArgs, errorResult);
            
            this.conversation.push({
                role: 'tool',
                tool_call_id: toolCall.id,
                content: JSON.stringify(errorResult)
            });
        }
    }

    async googleSearch(query) {
        return {
            results: [
                {
                    title: `Mock Search: ${query}`,
                    snippet: "This is a mock search result. In a real app, this would use the Google Custom Search API.",
                    link: "https://example.com",
                    displayLink: "example.com"
                }
            ]
        };
    }

    async aiPipeQuery(prompt, model = 'openai/gpt-4o-mini') {
        return {
            response: `This is a mock AI Pipe response for the prompt: "${prompt}".`,
            model: model
        };
    }

    async executeJavaScript(code) {
        try {
            const logs = [];
            const originalLog = console.log;
            console.log = (...args) => {
                logs.push(args.map(arg => String(arg)).join(' '));
                originalLog.apply(console, args);
            };

            const result = await Promise.race([
                new Promise(resolve => resolve(eval(code))),
                new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout')), 5000))
            ]);

            console.log = originalLog;

            return {
                result: result,
                output: logs.join('
'),
                success: true
            };
        } catch (error) {
            return {
                error: error.message,
                success: false
            };
        }
    }

    displayToolResult(toolName, args, result) {
        const messageElement = document.createElement('div');
        messageElement.className = 'message message--tool';
        
        let content = '';
        
        switch (toolName) {
            case 'google_search':
                content = this.renderSearchResults(args, result);
                break;
            case 'ai_pipe_query':
                content = this.renderAIPipeResult(args, result);
                break;
            case 'execute_javascript':
                content = this.renderCodeResult(args, result);
                break;
            default:
                content = `<div class="tool-result">...</div>`;
        }

        messageElement.innerHTML = `<div class="message__content">${content}</div>`;
        this.chatMessages.appendChild(messageElement);
        this.scrollToBottom();
    }

    renderSearchResults(args, result) {
        if (result.error) {
            return `<div class="error-message">Search failed: ${result.error}</div>`;
        }

        let html = `<div class="tool-result">
            <div class="tool-result__header">🔍 Google Search: "${args.query}"</div>
            <div class="tool-result__content">`;

        if (result.results && result.results.length > 0) {
            result.results.forEach(item => {
                html += `<div class="search-result">
                    <div class="search-result__title"><a href="${item.link}" target="_blank">${item.title}</a></div>
                    <div class="search-result__snippet">${item.snippet}</div>
                    <div class="search-result__url">${item.displayLink}</div>
                </div>`;
            });
        } else {
            html += '<p>No results found.</p>';
        }

        html += '</div></div>';
        return html;
    }

    renderAIPipeResult(args, result) {
        if (result.error) {
            return `<div class="error-message">AI Pipe query failed: ${result.error}</div>`;
        }

        return `<div class="tool-result">
            <div class="tool-result__header">🧠 AI Pipe Query (${result.model})</div>
            <div class="tool-result__content">
                <strong>Prompt:</strong> ${args.prompt}<br><br>
                <strong>Response:</strong><br>
                ${result.response}
            </div>
        </div>`;
    }

    renderCodeResult(args, result) {
        let html = `<div class="tool-result">
            <div class="tool-result__header">💻 JavaScript Execution</div>
            <div class="tool-result__content">
                <div class="code-block"><pre><code>${this.escapeHtml(args.code)}</code></pre></div>`;

        if (result.success) {
            if (result.output) {
                html += `<div class="code-output"><strong>Console Output:</strong>
${this.escapeHtml(result.output)}</div>`;
            }
            if (result.result !== undefined) {
                html += `<div class="code-output"><strong>Return Value:</strong>
${this.escapeHtml(String(result.result))}</div>`;
            }
        } else {
            html += `<div class="code-output error-message"><strong>Error:</strong>
${this.escapeHtml(result.error)}</div>`;
        }

        html += '</div></div>';
        return html;
    }

    addMessage(role, content) {
        const messageElement = document.createElement('div');
        messageElement.className = `message message--${role}`;
        
        const contentElement = document.createElement('div');
        contentElement.className = 'message__content';
        
        if (role === 'system' || role === 'tool') {
            contentElement.innerHTML = content;
        } else {
            contentElement.textContent = content;
        }
        
        messageElement.appendChild(contentElement);
        this.chatMessages.appendChild(messageElement);
        this.scrollToBottom();
    }

    showLoading(text) {
        this.loadingText.textContent = text;
        this.loadingIndicator.classList.remove('d-none');
        this.scrollToBottom();
    }

    hideLoading() {
        this.loadingIndicator.classList.add('d-none');
    }

    showError(message) {
        const alertContainer = document.createElement('div');
        alertContainer.className = 'position-fixed top-0 end-0 p-3'
        alertContainer.style.zIndex = '1050';
        
        const alert = document.createElement('div');
        alert.className = 'alert alert-danger alert-dismissible fade show';
        alert.innerHTML = `
            ${message}
            <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
        `;
        
        alertContainer.appendChild(alert);
        document.body.appendChild(alertContainer);
        
        setTimeout(() => {
            if (alertContainer.parentNode) {
                alertContainer.remove();
            }
        }, 5000);
    }

    scrollToBottom() {
        this.chatMessages.scrollTop = this.chatMessages.scrollHeight;
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.agent = new LLMAgent();
});

    setupEventListeners() {
        // Configure model button
        document.getElementById('configureModel').addEventListener('click', () => {
            this.modal.show();
        });

        // Save model configuration
        document.getElementById('saveModel').addEventListener('click', () => {
            this.saveModelConfig();
        });

        // Chat form submission
        this.chatForm.addEventListener('submit', (e) => {
            e.preventDefault();
            this.handleUserInput();
        });

        this.userInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                this.handleUserInput();
            }
        });
    }

    saveModelConfig() {
        const provider = document.getElementById('providerSelect').value;
        const model = document.getElementById('modelSelect').value;
        const apiKey = document.getElementById('apiKeyInput').value;

        if (!provider || !model || !apiKey) {
            this.showError('Please fill in all required fields (Provider, Model, and API Key).');
            return;
        }

        this.llmConfig = {
            provider,
            model,
            apiKey
        };

        this.modal.hide();
        this.enableInput();
        
        // Show success message
        this.addMessage('system', `✅ Model configured: ${provider}/${model}. You can now start chatting!`);
    }

    enableInput() {
        if (this.llmConfig) {
            this.userInput.disabled = false;
            this.sendButton.disabled = false;
            this.userInput.placeholder = "Ask me anything... I can search, code, and think!";
            this.userInput.focus();
        }
    }

    async handleUserInput() {
        const message = this.userInput.value.trim();
        if (!message || this.isProcessing) return;

        if (!this.llmConfig) {
            this.showError('Please configure your LLM model first.');
            return;
        }

        // Clear input
        this.userInput.value = '';
        
        // Add user message to conversation
        this.addMessage('user', message);
        this.conversation.push({ role: 'user', content: message });

        // Start agent loop
        await this.agentLoop();
    }

    async agentLoop() {
        this.isProcessing = true;
        this.showLoading('Agent is thinking...');

        try {
            while (true) {
                // Send conversation to LLM with tools
                const response = await this.callLLM();
                
                if (response.content) {
                    this.addMessage('agent', response.content);
                }

                // Check for tool calls
                if (response.tool_calls && response.tool_calls.length > 0) {
                    // Execute tool calls
                    for (const toolCall of response.tool_calls) {
                        await this.handleToolCall(toolCall);
                    }
                } else {
                    // No more tool calls, conversation turn is complete
                    break;
                }
            }
        } catch (error) {
            console.error('Agent loop error:', error);
            this.showError('An error occurred while processing your request: ' + error.message);
        } finally {
            this.hideLoading();
            this.isProcessing = false;
        }
    }

    async callLLM() {
        if (!this.llmConfig) {
            throw new Error('LLM not configured');
        }

        let apiUrl, headers;
        
        switch (this.llmConfig.provider) {
            case 'openai':
                apiUrl = 'https://api.openai.com/v1/chat/completions';
                headers = {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${this.llmConfig.apiKey}`
                };
                break;
            case 'anthropic':
                apiUrl = 'https://api.anthropic.com/v1/messages';
                headers = {
                    'Content-Type': 'application/json',
                    'x-api-key': this.llmConfig.apiKey,
                    'anthropic-version': '2023-06-01'
                };
                break;
            default:
                throw new Error(`Unsupported provider: ${this.llmConfig.provider}`);
        }

        const response = await fetch(apiUrl, {
            method: 'POST',
            headers: headers,
            body: JSON.stringify({
                model: this.llmConfig.model,
                messages: this.conversation,
                tools: this.tools,
                tool_choice: 'auto',
                max_tokens: this.llmConfig.provider === 'anthropic' ? 4000 : undefined
            })
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`LLM API error: ${response.status} ${response.statusText} - ${errorText}`);
        }

        const data = await response.json();
        const message = this.llmConfig.provider === 'anthropic' 
            ? this.formatAnthropicResponse(data)
            : data.choices[0].message;

        // Add assistant message to conversation
        this.conversation.push(message);

        return message;
    }

    formatAnthropicResponse(data) {
        // Convert Anthropic response format to OpenAI format
        const content = data.content[0];
        return {
            role: 'assistant',
            content: content.type === 'text' ? content.text : null,
            tool_calls: data.content.filter(c => c.type === 'tool_use').map(tool => ({
                id: tool.id,
                type: 'function',
                function: {
                    name: tool.name,
                    arguments: JSON.stringify(tool.input)
                }
            }))
        };
    }

    async handleToolCall(toolCall) {
        const { name, arguments: args } = toolCall.function;
        const parsedArgs = JSON.parse(args);

        this.showLoading(`Executing ${name}...`);

        let result;
        try {
            switch (name) {
                case 'google_search':
                    result = await this.googleSearch(parsedArgs.query);
                    break;
                case 'ai_pipe_query':
                    result = await this.aiPipeQuery(parsedArgs.prompt, parsedArgs.model);
                    break;
                case 'execute_javascript':
                    result = await this.executeJavaScript(parsedArgs.code);
                    break;
                default:
                    result = { error: `Unknown tool: ${name}` };
            }

            this.displayToolResult(name, parsedArgs, result);

            // Add tool result to conversation
            this.conversation.push({
                role: 'tool',
                tool_call_id: toolCall.id,
                content: JSON.stringify(result)
            });

        } catch (error) {
            console.error(`Tool execution error for ${name}:`, error);
            const errorResult = { error: error.message };
            this.displayToolResult(name, parsedArgs, errorResult);
            
            this.conversation.push({
                role: 'tool',
                tool_call_id: toolCall.id,
                content: JSON.stringify(errorResult)
            });
        }
    }

    async googleSearch(query) {
        // For demo purposes, using a mock search since we don't have actual API keys
        // In a real implementation, you would use Google Custom Search JSON API
        return {
            results: [
                {
                    title: `Search results for: ${query}`,
                    snippet: "This is a demo search result. In a real implementation, this would use Google's Custom Search JSON API with your API key and search engine ID.",
                    link: "https://example.com",
                    displayLink: "example.com"
                },
                {
                    title: `Related information about ${query}`,
                    snippet: "Mock result showing how search results would be displayed. Replace this with actual Google Custom Search API integration.",
                    link: "https://demo.example.com",
                    displayLink: "demo.example.com"
                }
            ],
            searchInformation: {
                totalResults: "2",
                searchTime: 0.1
            }
        };
    }

    async aiPipeQuery(prompt, model = 'openai/gpt-4o-mini') {
        try {
            const response = await fetch('https://aipipe.org/api/v1/chat/completions', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    model: model,
                    messages: [{ role: 'user', content: prompt }]
                })
            });

            if (!response.ok) {
                throw new Error(`AI Pipe API error: ${response.status}`);
            }

            const data = await response.json();
            return {
                response: data.choices[0].message.content,
                model: model
            };
        } catch (error) {
            // Return mock response for demo
            return {
                response: `This is a mock AI Pipe response for the prompt: "${prompt}". In a real implementation, this would connect to the AI Pipe API at aipipe.org.`,
                model: model
            };
        }
    }

    async executeJavaScript(code) {
        try {
            // Capture console output
            const originalLog = console.log;
            const logs = [];
            console.log = (...args) => {
                logs.push(args.map(arg => typeof arg === 'object' ? JSON.stringify(arg) : String(arg)).join(' '));
                originalLog.apply(console, args);
            };

            // Execute code with timeout
            const result = await Promise.race([
                new Promise((resolve) => {
                    try {
                        const output = eval(code);
                        resolve(output);
                    } catch (error) {
                        throw error;
                    }
                }),
                new Promise((_, reject) => {
                    setTimeout(() => reject(new Error('Code execution timeout')), 5000);
                })
            ]);

            // Restore original console.log
            console.log = originalLog;

            return {
                result: result,
                output: logs.join('\n'),
                success: true
            };
        } catch (error) {
            console.log = originalLog; // Restore if error occurred
            return {
                error: error.message,
                success: false
            };
        }
    }

    displayToolResult(toolName, args, result) {
        const messageElement = document.createElement('div');
        messageElement.className = 'message message--tool';
        
        let content = '';
        
        switch (toolName) {
            case 'google_search':
                content = this.renderSearchResults(args, result);
                break;
            case 'ai_pipe_query':
                content = this.renderAIPipeResult(args, result);
                break;
            case 'execute_javascript':
                content = this.renderCodeResult(args, result);
                break;
            default:
                content = `<div class="tool-result">
                    <div class="tool-result__header">🔧 ${toolName}</div>
                    <div class="tool-result__content">${JSON.stringify(result, null, 2)}</div>
                </div>`;
        }

        messageElement.innerHTML = `<div class="message__content">${content}</div>`;
        this.chatMessages.appendChild(messageElement);
        this.scrollToBottom();
    }

    renderSearchResults(args, result) {
        if (result.error) {
            return `<div class="error-message">Search failed: ${result.error}</div>`;
        }

        let html = `<div class="tool-result">
            <div class="tool-result__header">🔍 Google Search: "${args.query}"</div>
            <div class="tool-result__content">`;

        if (result.results && result.results.length > 0) {
            result.results.forEach(item => {
                html += `<div class="search-result">
                    <div class="search-result__title">
                        <a href="${item.link}" target="_blank">${item.title}</a>
                    </div>
                    <div class="search-result__snippet">${item.snippet}</div>
                    <div class="search-result__url">${item.displayLink}</div>
                </div>`;
            });
        } else {
            html += '<p>No results found.</p>';
        }

        html += '</div></div>';
        return html;
    }

    renderAIPipeResult(args, result) {
        if (result.error) {
            return `<div class="error-message">AI Pipe query failed: ${result.error}</div>`;
        }

        return `<div class="tool-result">
            <div class="tool-result__header">🧠 AI Pipe Query (${result.model})</div>
            <div class="tool-result__content">
                <strong>Prompt:</strong> ${args.prompt}<br><br>
                <strong>Response:</strong><br>
                ${result.response}
            </div>
        </div>`;
    }

    renderCodeResult(args, result) {
        let html = `<div class="tool-result">
            <div class="tool-result__header">💻 JavaScript Execution</div>
            <div class="tool-result__content">
                <div class="code-block">
                    <pre><code>${this.escapeHtml(args.code)}</code></pre>`;

        if (result.success) {
            if (result.output) {
                html += `<div class="code-output"><strong>Console Output:</strong>\n${this.escapeHtml(result.output)}</div>`;
            }
            if (result.result !== undefined) {
                html += `<div class="code-output"><strong>Return Value:</strong>\n${this.escapeHtml(String(result.result))}</div>`;
            }
        } else {
            html += `<div class="code-output error-message"><strong>Error:</strong>\n${this.escapeHtml(result.error)}</div>`;
        }

        html += '</div></div></div>';
        return html;
    }

    addMessage(role, content) {
        const messageElement = document.createElement('div');
        messageElement.className = `message message--${role}`;
        
        const contentElement = document.createElement('div');
        contentElement.className = 'message__content';
        
        if (role === 'system') {
            contentElement.innerHTML = content;
        } else {
            contentElement.textContent = content;
        }
        
        messageElement.appendChild(contentElement);
        this.chatMessages.appendChild(messageElement);
        this.scrollToBottom();
    }

    showLoading(text) {
        this.loadingText.textContent = text;
        this.loadingIndicator.classList.remove('d-none');
        this.scrollToBottom();
    }

    hideLoading() {
        this.loadingIndicator.classList.add('d-none');
    }

    showError(message) {
        const alert = document.createElement('div');
        alert.className = 'alert alert-danger alert-dismissible fade show m-3';
        alert.innerHTML = `
            ${message}
            <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
        `;
        document.body.insertBefore(alert, document.body.firstChild);
        
        // Auto-dismiss after 5 seconds
        setTimeout(() => {
            if (alert.parentNode) {
                alert.remove();
            }
        }, 5000);
    }

    scrollToBottom() {
        setTimeout(() => {
            this.chatMessages.scrollTop = this.chatMessages.scrollHeight;
        }, 100);
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
}

// Initialize the agent when the page loads
document.addEventListener('DOMContentLoaded', () => {
    window.agent = new LLMAgent();
});
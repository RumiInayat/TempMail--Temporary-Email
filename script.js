class TempMailApp {
    constructor() {
        this.baseUrl = 'https://api.mail.tm';
        this.currentAccount = null;
        this.token = null;
        this.expiryTime = null;
        this.timerInterval = null;
        this.autoRefreshInterval = null;
        this.refreshTimerInterval = null;
        this.refreshCountdown = 5;
        this.isDarkMode = true;
        this.retryCount = 0;
        this.maxRetries = 3;
        this.init();
    }

    init() {
        document.getElementById('generateBtn').addEventListener('click', () => this.generateEmail());
        document.getElementById('refreshBtn').addEventListener('click', () => this.refreshInbox());
        document.getElementById('themeToggle').addEventListener('click', () => this.toggleTheme());
        document.querySelector('.close').addEventListener('click', () => this.closeModal());
        document.getElementById('emailModal').addEventListener('click', (e) => {
            if (e.target === document.getElementById('emailModal')) {
                this.closeModal();
            }
        });
        
        // Auto-generate email on load
        this.generateEmail();
    }

    async apiRequest(endpoint, method = 'GET', body = null, retryCount = 0) {
        const options = {
            method,
            headers: {
                'Content-Type': 'application/json'
            }
        };

        if (this.token) {
            options.headers['Authorization'] = `Bearer ${this.token}`;
        }

        if (body) {
            options.body = JSON.stringify(body);
        }

        try {
            const response = await fetch(`${this.baseUrl}${endpoint}`, options);
            
            if (response.status === 429 && retryCount < this.maxRetries) {
                const delay = Math.pow(2, retryCount) * 1000; // Exponential backoff
                await new Promise(resolve => setTimeout(resolve, delay));
                return this.apiRequest(endpoint, method, body, retryCount + 1);
            }
            
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            return await response.json();
        } catch (error) {
            console.error('API request failed:', error);
            throw error;
        }
    }

    async generateEmail() {
        const btn = document.getElementById('generateBtn');
        const display = document.getElementById('emailDisplay');
        const timer = document.getElementById('timer');
        
        btn.textContent = 'Generating...';
        btn.disabled = true;
        
        // Clear existing timers
        this.clearTimers();

        try {
            // Get available domains
            const domains = await this.apiRequest('/domains');
            const domain = domains['hydra:member'][0].domain;
            
            // Create account
            const username = `temp${Date.now()}`;
            const password = 'temppass123';
            const email = `${username}@${domain}`;
            
            const account = await this.apiRequest('/accounts', 'POST', {
                address: email,
                password: password
            });
            
            // Get token
            const auth = await this.apiRequest('/token', 'POST', {
                address: email,
                password: password
            });
            
            this.token = auth.token;
            this.currentAccount = account;
            this.expiryTime = Date.now() + (10 * 60 * 1000); // 10 minutes
            this.currentEmail = email;
            
            document.getElementById('emailText').textContent = email;
            display.classList.remove('hidden');
            
            // Add copy button functionality
            document.getElementById('copyBtn').onclick = () => this.copyEmail();
            
            // Start timer and auto-refresh
            this.startTimer();
            this.startAutoRefresh();
            
        } catch (error) {
            document.getElementById('emailText').textContent = `Failed to generate email: ${error.message}`;
            display.classList.remove('hidden');
        } finally {
            btn.textContent = 'Generate New Email';
            btn.disabled = false;
        }
    }

    async refreshInbox() {
        if (!this.token) {
            this.showError('Please generate an email first');
            return;
        }

        const btn = document.getElementById('refreshBtn');
        const emailList = document.getElementById('emailList');
        
        btn.textContent = 'Refreshing...';
        btn.disabled = true;
        
        // Reset refresh timer
        this.refreshCountdown = 5;
        
        // Show loading spinner
        emailList.innerHTML = `
            <div class="flex items-center justify-center py-8">
                <div class="animate-spin rounded-full h-8 w-8 border-b-2 ${this.isDarkMode ? 'border-blue-400' : 'border-blue-500'}"></div>
                <span class="ml-3 ${this.isDarkMode ? 'text-gray-400' : 'text-gray-600'}">Loading emails...</span>
            </div>
        `;

        try {
            const response = await this.apiRequest('/messages');
            
            if (response['hydra:member'] && response['hydra:member'].length > 0) {
                emailList.innerHTML = '';
                response['hydra:member'].forEach((email, index) => {
                    const emailItem = document.createElement('div');
                    emailItem.className = this.isDarkMode ? 
                        'bg-gray-700 hover:bg-gray-600 p-4 rounded-lg cursor-pointer border border-gray-600 transition-colors' :
                        'bg-gray-50 hover:bg-gray-100 p-4 rounded-lg cursor-pointer border border-gray-300 transition-colors';
                    emailItem.innerHTML = `
                        <div class="flex items-start gap-3">
                            <span class="${this.isDarkMode ? 'bg-blue-600 text-white' : 'bg-blue-500 text-white'} text-xs px-2 py-1 rounded-full font-medium min-w-[24px] text-center">${index + 1}</span>
                            <div class="flex-1">
                                <div class="font-semibold ${this.isDarkMode ? 'text-white' : 'text-gray-800'}">${email.subject || 'No Subject'}</div>
                                <div class="text-sm ${this.isDarkMode ? 'text-gray-300' : 'text-gray-600'}">From: ${email.from.address}</div>
                                <div class="text-xs ${this.isDarkMode ? 'text-gray-400' : 'text-gray-500'}">${new Date(email.createdAt).toLocaleString()}</div>
                            </div>
                        </div>
                    `;
                    emailItem.addEventListener('click', () => this.showEmailContent(email));
                    emailList.appendChild(emailItem);
                });
            } else {
                emailList.innerHTML = `
                    <div class="text-center ${this.isDarkMode ? 'text-gray-400' : 'text-gray-600'} py-12">
                        <svg class="w-16 h-16 mx-auto mb-4 ${this.isDarkMode ? 'text-gray-500' : 'text-gray-400'}" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M3 8l7.89 4.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"></path>
                        </svg>
                        <p class="text-lg font-medium">No Emails Yet</p>
                        <p class="text-sm">Inbox is Empty</p>
                    </div>
                `;
            }
        } catch (error) {
            emailList.innerHTML = `<div class="text-red-400 bg-red-900 p-4 rounded">Failed to load emails: ${error.message}</div>`;
        } finally {
            btn.textContent = 'Refresh';
            btn.disabled = false;
        }
    }

    async showEmailContent(email) {
        const modal = document.getElementById('emailModal');
        const content = document.getElementById('emailContent');
        
        // Show loading spinner in modal
        content.innerHTML = `
            <div class="flex items-center justify-center py-12">
                <div class="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-400"></div>
                <span class="ml-4 text-gray-400 text-lg">Loading email content...</span>
            </div>
        `;
        modal.classList.remove('hidden');
        modal.classList.add('flex');

        try {
            const response = await this.apiRequest(`/messages/${email.id}`);
            
            content.innerHTML = `
                <h4 class="text-xl font-semibold mb-3 text-white">${response.subject || 'No Subject'}</h4>
                <div class="text-sm text-gray-400 mb-4">
                    <p><strong>From:</strong> ${response.from.address}</p>
                    <p><strong>To:</strong> ${response.to[0].address}</p>
                    <p><strong>Date:</strong> ${new Date(response.createdAt).toLocaleString()}</p>
                </div>
                <hr class="my-4 border-gray-600">
                <div class="whitespace-pre-wrap break-words text-gray-300">
                    ${response.text || response.html || 'No content available'}
                </div>
            `;
        } catch (error) {
            content.innerHTML = `<div class="text-red-400 bg-red-900 p-4 rounded">Failed to load email content: ${error.message}</div>`;
        }
    }

    closeModal() {
        const modal = document.getElementById('emailModal');
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }

    showError(message) {
        const emailList = document.getElementById('emailList');
        emailList.innerHTML = `<div class="text-red-400 bg-red-900 p-4 rounded">${message}</div>`;
    }

    startTimer() {
        const timer = document.getElementById('timer');
        const timerProgress = document.getElementById('timerProgress');
        const timerText = document.getElementById('timerText');
        const totalDuration = 10 * 60 * 1000; // 10 minutes
        
        timer.classList.remove('hidden');
        
        // Reset progress circle
        timerProgress.style.strokeDashoffset = '0';
        timerProgress.setAttribute('stroke', '#facc15'); // yellow-400
        timerText.className = 'text-yellow-400 font-bold text-sm';
        
        this.timerInterval = setInterval(() => {
            const remaining = this.expiryTime - Date.now();
            
            if (remaining <= 0) {
                timerText.textContent = '0:00';
                timerProgress.style.strokeDashoffset = '100';
                clearInterval(this.timerInterval);
                setTimeout(() => this.generateEmail(), 2000);
                return;
            }
            
            const minutes = Math.floor(remaining / 60000);
            const seconds = Math.floor((remaining % 60000) / 1000);
            const progress = ((totalDuration - remaining) / totalDuration) * 100;
            
            timerProgress.style.strokeDashoffset = 100 - progress;
            timerText.textContent = `${minutes}:${seconds.toString().padStart(2, '0')}`;
            
            // Change color as time runs out
            if (minutes <= 2) {
                timerProgress.setAttribute('stroke', '#f87171'); // red-400
                timerText.className = 'text-red-400 font-bold text-sm';
            } else if (minutes <= 5) {
                timerProgress.setAttribute('stroke', '#fb923c'); // orange-400
                timerText.className = 'text-orange-400 font-bold text-sm';
            }
        }, 1000);
    }

    startAutoRefresh() {
        const refreshTimer = document.getElementById('refreshTimer');
        refreshTimer.classList.remove('hidden');
        
        this.autoRefreshInterval = setInterval(() => {
            if (this.token) {
                this.refreshInbox();
            }
        }, 5000); // Refresh every 5 seconds
        
        this.refreshTimerInterval = setInterval(() => {
            refreshTimer.textContent = `${this.refreshCountdown}s`;
            this.refreshCountdown--;
            
            if (this.refreshCountdown < 0) {
                this.refreshCountdown = 5;
            }
        }, 1000);
    }

    clearTimers() {
        if (this.timerInterval) {
            clearInterval(this.timerInterval);
        }
        if (this.autoRefreshInterval) {
            clearInterval(this.autoRefreshInterval);
        }
        if (this.refreshTimerInterval) {
            clearInterval(this.refreshTimerInterval);
        }
    }

    async copyEmail() {
        const btn = document.getElementById('copyBtn');
        const originalText = btn.innerHTML;
        
        try {
            await navigator.clipboard.writeText(this.currentEmail);
            btn.innerHTML = `
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path>
                </svg>
                Copied!
            `;
            btn.classList.remove('bg-green-600', 'hover:bg-green-700');
            btn.classList.add('bg-green-500');
            
            setTimeout(() => {
                btn.innerHTML = originalText;
                btn.classList.remove('bg-green-500');
                btn.classList.add('bg-green-600', 'hover:bg-green-700');
            }, 2000);
        } catch (error) {
            console.error('Failed to copy:', error);
        }
    }

    toggleTheme() {
        this.isDarkMode = !this.isDarkMode;
        const body = document.body;
        const container = document.getElementById('appContainer');
        const sunIcon = document.getElementById('sunIcon');
        const moonIcon = document.getElementById('moonIcon');
        
        if (this.isDarkMode) {
            // Dark theme
            body.className = 'bg-gray-900 min-h-screen';
            container.className = 'w-full bg-gray-800 shadow-2xl transition-colors duration-300';
            sunIcon.classList.remove('hidden');
            moonIcon.classList.add('hidden');
        } else {
            // Light theme
            body.className = 'bg-gray-100 min-h-screen';
            container.className = 'w-full bg-white shadow-2xl transition-colors duration-300';
            sunIcon.classList.add('hidden');
            moonIcon.classList.remove('hidden');
        }
        
        // Update all elements with theme-specific classes
        this.updateThemeClasses();
    }

    updateThemeClasses() {
        const elements = {
            h1: document.querySelector('h1'),
            h2: document.querySelector('h2'),
            timer: document.getElementById('timer'),
            emailDisplay: document.getElementById('emailDisplay'),
            emailText: document.getElementById('emailText'),
            emailList: document.getElementById('emailList'),
            modal: document.getElementById('emailModal')
        };
        
        const footer = document.getElementById('footer');
        
        if (this.isDarkMode) {
            elements.h1.className = 'text-4xl font-bold text-white';
            elements.h2.className = 'text-2xl font-semibold text-white';
            elements.timer.className = 'relative w-20 h-20 hidden';
            footer.className = 'border-t border-gray-600 mt-8 py-6';
        } else {
            elements.h1.className = 'text-4xl font-bold text-gray-800';
            elements.h2.className = 'text-2xl font-semibold text-gray-800';
            elements.timer.className = 'relative w-20 h-20 hidden';
            footer.className = 'border-t border-gray-300 mt-8 py-6';
        }
    }
}

// Initialize the app when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new TempMailApp();
});
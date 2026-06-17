/**
 * AuraTask - Premium Task Manager
 * Core Application Logic
 */

document.addEventListener('DOMContentLoaded', () => {
    // ==========================================================================
    // STATE MANAGEMENT
    // ==========================================================================
    let tasks = [];
    let editingTaskId = null;
    let currentFilter = 'all'; // 'all' | 'active' | 'completed'
    let searchQuery = '';

    // Default onboarding tasks if local storage is empty
    const defaultTasks = [
        {
            id: 'onboard-1',
            text: 'Welcome to AuraTask! Tap the checkbox on the left to complete this task.',
            completed: false,
            category: 'personal',
            priority: 'low',
            createdAt: Date.now()
        },
        {
            id: 'onboard-2',
            text: 'Use categories (Work, Health...) and priorities (High, Med, Low) to group your goals.',
            completed: false,
            category: 'work',
            priority: 'medium',
            createdAt: Date.now() - 10000
        },
        {
            id: 'onboard-3',
            text: 'Double-click task text or click the edit icon to edit a task inline.',
            completed: false,
            category: 'other',
            priority: 'high',
            createdAt: Date.now() - 20000
        }
    ];

    // ==========================================================================
    // DOM SELECTORS
    // ==========================================================================
    const todoForm = document.getElementById('todo-form');
    const taskInput = document.getElementById('task-input');
    const categorySelect = document.getElementById('category-select');
    const prioritySelect = document.getElementById('priority-select');
    const searchInput = document.getElementById('search-input');
    const filterTabsContainer = document.getElementById('filter-tabs');
    const clearCompletedBtn = document.getElementById('clear-completed');
    const todoList = document.getElementById('todo-list');
    const emptyState = document.getElementById('empty-state');
    const progressPct = document.getElementById('progress-pct');
    const progressBar = document.getElementById('progress-bar');
    const themeToggleBtn = document.getElementById('theme-toggle');
    const moonIcon = document.getElementById('moon-icon');
    const sunIcon = document.getElementById('sun-icon');
    const dateDisplay = document.getElementById('current-date');
    const toastContainer = document.getElementById('toast-container');

    // ==========================================================================
    // INITIALIZATION & PREFERENCES
    // ==========================================================================
    function init() {
        // 1. Set current date
        const options = { weekday: 'long', month: 'long', day: 'numeric' };
        dateDisplay.textContent = new Date().toLocaleDateString('en-US', options);

        // 2. Load Theme Preference
        const savedTheme = localStorage.getItem('auraTask-theme') || 'dark';
        if (savedTheme === 'light') {
            document.body.classList.add('light-theme');
            sunIcon.style.display = 'block';
            moonIcon.style.display = 'none';
        } else {
            document.body.classList.remove('light-theme');
            sunIcon.style.display = 'none';
            moonIcon.style.display = 'block';
        }

        // 3. Load Tasks
        const savedTasks = localStorage.getItem('auraTask-tasks');
        if (savedTasks) {
            tasks = JSON.parse(savedTasks);
        } else {
            tasks = [...defaultTasks];
            saveTasksToStorage();
        }

        // 4. Register Event Listeners
        registerEventListeners();

        // 5. Initial Render
        render();
    }

    // ==========================================================================
    // EVENT LISTENERS
    // ==========================================================================
    function registerEventListeners() {
        // Task Form Submit
        todoForm.addEventListener('submit', (e) => {
            e.preventDefault();
            handleAddTask();
        });

        // Search Input
        searchInput.addEventListener('input', (e) => {
            searchQuery = e.target.value.trim().toLowerCase();
            render();
        });

        // Filter Tabs
        filterTabsContainer.addEventListener('click', (e) => {
            const btn = e.target.closest('.filter-btn');
            if (!btn) return;
            
            // Toggle active class
            filterTabsContainer.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            
            currentFilter = btn.dataset.filter;
            render();
        });

        // Clear Completed Tasks
        clearCompletedBtn.addEventListener('click', handleClearCompleted);

        // Theme Toggle Button
        themeToggleBtn.addEventListener('click', handleThemeToggle);
    }

    // ==========================================================================
    // ACTIONS & STATE MUTATIONS
    // ==========================================================================
    
    // Add Task
    function handleAddTask() {
        const text = taskInput.value.trim();
        const category = categorySelect.value;
        const priority = prioritySelect.value;

        if (!text) {
            showToast('Please enter a task description!', 'danger');
            return;
        }

        const newTask = {
            id: 'task-' + Date.now(),
            text: text,
            completed: false,
            category: category,
            priority: priority,
            createdAt: Date.now()
        };

        tasks.unshift(newTask); // Add to the top of the list
        saveTasksToStorage();
        
        // Reset input fields
        taskInput.value = '';
        taskInput.focus();

        render();
        showToast('Task added successfully!', 'success');
    }

    // Toggle Task Completed
    function handleToggleTask(id) {
        const task = tasks.find(t => t.id === id);
        if (!task) return;

        task.completed = !task.completed;
        saveTasksToStorage();
        
        // Cancel editing if completed
        if (task.completed && editingTaskId === id) {
            editingTaskId = null;
        }

        render();

        if (task.completed) {
            showToast('Task marked as completed! 🎉', 'success');
        } else {
            showToast('Task marked as pending.', 'info');
        }
    }

    // Trigger Task Delete with slide-out animation
    function handleDeleteTask(id) {
        const taskElement = todoList.querySelector(`[data-id="${id}"]`);
        if (!taskElement) return;

        // Add class to trigger CSS keyframe animation
        taskElement.classList.add('slide-out');

        // Wait for the slide-out transition to complete (350ms in CSS)
        setTimeout(() => {
            tasks = tasks.filter(t => t.id !== id);
            if (editingTaskId === id) {
                editingTaskId = null;
            }
            saveTasksToStorage();
            render();
            showToast('Task deleted successfully.', 'info');
        }, 350);
    }

    // Enter Edit Mode
    function handleStartEditing(id) {
        const task = tasks.find(t => t.id === id);
        // Do not edit completed tasks
        if (!task || task.completed) return;

        editingTaskId = id;
        render();

        // Focus and select input text
        const editInput = todoList.querySelector(`[data-id="${id}"] .task-edit-input`);
        if (editInput) {
            editInput.focus();
            editInput.select();
            
            // Attach temporary event listeners for editing
            editInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    handleSaveEdit(id, editInput.value);
                } else if (e.key === 'Escape') {
                    editingTaskId = null;
                    render();
                }
            });

            editInput.addEventListener('blur', () => {
                handleSaveEdit(id, editInput.value);
            });
        }
    }

    // Save Task Edit
    function handleSaveEdit(id, newText) {
        // Guard to prevent double execution (e.g. keypress 'Enter' followed by 'blur')
        if (editingTaskId !== id) return;

        const trimmedText = newText.trim();
        const taskIndex = tasks.findIndex(t => t.id === id);

        if (taskIndex === -1) return;

        if (!trimmedText) {
            // If empty, delete or ignore. Let's cancel editing and show warning.
            editingTaskId = null;
            render();
            showToast('Task description cannot be empty.', 'danger');
            return;
        }

        // Only save and notify if the text actually changed
        if (tasks[taskIndex].text !== trimmedText) {
            tasks[taskIndex].text = trimmedText;
            saveTasksToStorage();
            showToast('Task updated successfully.', 'success');
        }

        editingTaskId = null;
        render();
    }

    // Clear All Completed Tasks
    function handleClearCompleted() {
        const completedCount = tasks.filter(t => t.completed).length;
        if (completedCount === 0) {
            showToast('No completed tasks to clear.', 'info');
            return;
        }

        // Slide out all completed task cards simultaneously
        const completedElements = todoList.querySelectorAll('.task-item.completed');
        completedElements.forEach(el => el.classList.add('slide-out'));

        setTimeout(() => {
            tasks = tasks.filter(t => !t.completed);
            saveTasksToStorage();
            render();
            showToast(`Cleared ${completedCount} completed task(s).`, 'success');
        }, 350);
    }

    // Theme Toggle Handler
    function handleThemeToggle() {
        const isLightTheme = document.body.classList.toggle('light-theme');
        if (isLightTheme) {
            sunIcon.style.display = 'block';
            moonIcon.style.display = 'none';
            localStorage.setItem('auraTask-theme', 'light');
            showToast('Switched to Light Theme.', 'info');
        } else {
            sunIcon.style.display = 'none';
            moonIcon.style.display = 'block';
            localStorage.setItem('auraTask-theme', 'dark');
            showToast('Switched to Dark Theme.', 'info');
        }
    }

    // ==========================================================================
    // DATA PERSISTENCE & UTILS
    // ==========================================================================
    function saveTasksToStorage() {
        localStorage.setItem('auraTask-tasks', JSON.stringify(tasks));
    }

    // Update Top Progress Section
    function updateProgress() {
        const total = tasks.length;
        const completed = tasks.filter(t => t.completed).length;
        const percentage = total === 0 ? 0 : Math.round((completed / total) * 100);
        
        progressPct.textContent = `${percentage}%`;
        progressBar.style.width = `${percentage}%`;
    }

    // ==========================================================================
    // RENDERING LOGIC
    // ==========================================================================
    function render() {
        // 1. Update Progress Tracker
        updateProgress();

        // 2. Filter tasks
        let filteredTasks = tasks;

        // Apply Status Filter
        if (currentFilter === 'active') {
            filteredTasks = filteredTasks.filter(t => !t.completed);
        } else if (currentFilter === 'completed') {
            filteredTasks = filteredTasks.filter(t => t.completed);
        }

        // Apply Search Filter
        if (searchQuery) {
            filteredTasks = filteredTasks.filter(t => 
                t.text.toLowerCase().includes(searchQuery)
            );
        }

        // Clear existing list
        todoList.innerHTML = '';

        // 3. Handle Empty State
        if (filteredTasks.length === 0) {
            todoList.style.display = 'none';
            emptyState.style.display = 'flex';
            return;
        } else {
            todoList.style.display = 'flex';
            emptyState.style.display = 'none';
        }

        // 4. Generate & Insert DOM Elements
        filteredTasks.forEach(task => {
            const li = document.createElement('li');
            li.className = `task-item ${task.completed ? 'completed' : ''}`;
            li.dataset.id = task.id;

            // HTML layout for a single task row
            const isEditing = editingTaskId === task.id;

            li.innerHTML = `
                <div class="task-left">
                    <!-- Checkbox container -->
                    <label class="checkbox-container">
                        <input type="checkbox" ${task.completed ? 'checked' : ''} data-action="toggle">
                        <span class="checkbox-custom"></span>
                    </label>
                    
                    <!-- Task description content -->
                    <div class="task-details">
                        ${isEditing 
                            ? `<input type="text" class="task-edit-input" value="${escapeHtml(task.text)}" maxLength="120">`
                            : `<span class="task-text" data-action="edit-trigger">${escapeHtml(task.text)}</span>`
                        }
                        
                        <!-- Badges Section -->
                        <div class="task-badges">
                            <!-- Category Badge -->
                            <span class="category-badge ${task.category}">
                                ${capitalizeFirstLetter(task.category)}
                            </span>
                            
                            <!-- Priority Badge -->
                            <span class="priority-badge ${task.priority}">
                                ${task.priority}
                            </span>
                        </div>
                    </div>
                </div>

                <!-- Action buttons -->
                <div class="task-actions">
                    ${isEditing 
                        ? `
                            <button class="action-btn edit-btn" data-action="save" title="Save Edit">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                    <polyline points="20 6 9 17 4 12"></polyline>
                                </svg>
                            </button>
                        `
                        : `
                            <button class="action-btn edit-btn" data-action="edit" title="Edit Task" ${task.completed ? 'disabled style="opacity: 0.3; cursor: not-allowed;"' : ''}>
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                                    <path d="M18.5 2.5a2.121 2.121 0 1 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                                </svg>
                            </button>
                        `
                    }
                    <button class="action-btn delete-btn" data-action="delete" title="Delete Task">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <polyline points="3 6 5 6 21 6"></polyline>
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                            <line x1="10" y1="11" x2="10" y2="17"></line>
                            <line x1="14" y1="11" x2="14" y2="17"></line>
                        </svg>
                    </button>
                </div>
            `;

            // EVENT LISTENERS INSIDE DYNAMIC ELEMENT
            // Toggle completed status (clicking checkbox)
            const checkbox = li.querySelector('input[type="checkbox"]');
            checkbox.addEventListener('change', () => handleToggleTask(task.id));

            // Trigger inline edit mode via double-click on task text
            if (!task.completed) {
                const textSpan = li.querySelector('.task-text');
                if (textSpan) {
                    textSpan.addEventListener('dblclick', () => handleStartEditing(task.id));
                }
            }

            // Bind individual buttons
            const editBtn = li.querySelector('[data-action="edit"]');
            if (editBtn) {
                editBtn.addEventListener('click', () => handleStartEditing(task.id));
            }

            const saveBtn = li.querySelector('[data-action="save"]');
            if (saveBtn) {
                saveBtn.addEventListener('click', () => {
                    const editInput = li.querySelector('.task-edit-input');
                    if (editInput) handleSaveEdit(task.id, editInput.value);
                });
            }

            const deleteBtn = li.querySelector('[data-action="delete"]');
            deleteBtn.addEventListener('click', () => handleDeleteTask(task.id));

            todoList.appendChild(li);
        });
    }

    // ==========================================================================
    // TOAST NOTIFICATIONS Helper
    // ==========================================================================
    function showToast(message, type = 'success') {
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;

        let iconSvg = '';
        if (type === 'success') {
            iconSvg = `
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="width:16px;height:16px;">
                    <polyline points="20 6 9 17 4 12"></polyline>
                </svg>
            `;
        } else if (type === 'info') {
            iconSvg = `
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="width:16px;height:16px;">
                    <circle cx="12" cy="12" r="10"></circle>
                    <line x1="12" y1="16" x2="12" y2="12"></line>
                    <line x1="12" y1="8" x2="12.01" y2="8"></line>
                </svg>
            `;
        } else if (type === 'danger') {
            iconSvg = `
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="width:16px;height:16px;">
                    <circle cx="12" cy="12" r="10"></circle>
                    <line x1="12" y1="8" x2="12" y2="12"></line>
                    <line x1="12" y1="16" x2="12.01" y2="16"></line>
                </svg>
            `;
        }

        toast.innerHTML = `
            <div class="toast-icon-box">${iconSvg}</div>
            <span>${message}</span>
            <button class="toast-close" aria-label="Close Notification">&times;</button>
        `;

        // Add dismiss handler
        const closeBtn = toast.querySelector('.toast-close');
        closeBtn.addEventListener('click', () => {
            dismissToast(toast);
        });

        // Append to container
        toastContainer.appendChild(toast);

        // Auto remove after 3.5 seconds
        setTimeout(() => {
            if (toast.parentNode) {
                dismissToast(toast);
            }
        }, 3500);
    }

    function dismissToast(toast) {
        toast.classList.add('removing');
        // Wait for CSS animation to end before DOM removal
        toast.addEventListener('animationend', (e) => {
            if (e.animationName === 'toastFadeOut') {
                toast.remove();
            }
        });
        
        // Fallback removal if animation event doesn't fire
        setTimeout(() => {
            if (toast.parentNode) toast.remove();
        }, 400);
    }

    // ==========================================================================
    // TEXT UTIL HELPERS
    // ==========================================================================
    function escapeHtml(text) {
        const map = {
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#039;'
        };
        return text.replace(/[&<>"']/g, function(m) { return map[m]; });
    }

    function capitalizeFirstLetter(string) {
        if (!string) return '';
        return string.charAt(0).toUpperCase() + string.slice(1);
    }

    // Initialize Application
    init();
});

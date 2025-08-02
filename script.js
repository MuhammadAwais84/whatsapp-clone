// ========== SESSION MANAGEMENT ==========
// Generate unique session ID for this browser tab
const SESSION_ID = `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`

// ========== GLOBAL VARIABLES ==========
let currentUser = null
let activeChat = null
let messagePollingInterval = null
let typingTimeout = null
let lastMessageCount = 0

// --- MAIN APP UI TEMPLATE ---
const mainAppHTML = `
  <div class="sidebar">
    <div class="sidebar-top">
      <button class="sidebar-btn active" title="Chats" data-tab="chats">
        <i class="fa-solid fa-comments"></i>
      </button>
      <button class="sidebar-btn" title="Status" data-tab="status">
        <i class="fa-solid fa-circle-notch"></i>
      </button>
      <button class="sidebar-btn" title="Settings" data-tab="settings">
        <i class="fa-solid fa-gear"></i>
      </button>
    </div>
    <div class="sidebar-bottom">
      <button class="sidebar-btn" title="Profile" data-tab="profile">
        <i class="fa-solid fa-user"></i>
      </button>
    </div>
  </div>
  
  <div class="chat-bar grid-active">
    <div class="chat-header">
      <h1>WhatsApp Clone</h1>
      <div class="butons">
        <button class="show-users-btn" title="Show All Users">
          <i class="fa-solid fa-users"></i>
        </button>
        <button class="logout-btn" title="Logout">
          <i class="fa-solid fa-sign-out-alt"></i>
        </button>
      </div>
    </div>
    <div class="chat-container"></div>
    <div class="all-users-list" style="display:none;"></div>
  </div>
  
  <div class="status-bar display-none">
    <div class="status-header">
      <h2>Status</h2>
      <button class="add-status-btn">
        <i class="fa-solid fa-plus"></i>
      </button>
    </div>
    <div class="status-list"></div>
  </div>
  
  <div class="settings-bar display-none">
    <div class="settings-header">
      <h2>Settings</h2>
    </div>
    <div class="settings-options">
      <div class="settings-option">
        <label for="theme-select">Theme:</label>
        <select id="theme-select">
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
      </div>
      <button class="logout-btn" title="Logout">
        <i class="fa-solid fa-sign-out-alt"></i> Logout
      </button>
    </div>
  </div>
  
  <div class="chat-window">
    <div class="chat-info-placeholder">
      <i class="fa-solid fa-comments"></i>
      <h2>Welcome to WhatsApp Clone</h2>
      <p>Select a chat from the left to start messaging.</p>
    </div>
  </div>
`

// ========== CHAT WINDOW TEMPLATE ==========
const chatWindowHTML = `
  <div class="chat-window-header">
    <img class="chat-window-profile-pic" src="/placeholder.svg?height=48&width=48" alt="Profile Picture" />
    <div class="chat-window-profile-info">
      <div class="chat-window-profile-name"></div>
      <div class="chat-window-profile-status">Online</div>
    </div>
  </div>
  <div class="chat-messages" id="chat-messages-container">
    <!-- Messages will be loaded here -->
  </div>
  <form class="chat-input-section" autocomplete="off" id="message-form">
    <input type="text" class="chat-input" id="message-input" placeholder="Type a message..." />
    <button type="submit" class="send-btn" title="Send">
      <i class="fa-solid fa-paper-plane"></i>
    </button>
  </form>
`

const statusWindowHTML = `
  <div class="status-info-center">
    <div class="status-info-content">
      <i class="fa-solid fa-circle-notch"></i>
      <h3>Status Tab</h3>
      <p>Here you can view and share status updates with your contacts, just like WhatsApp.</p>
    </div>
  </div>
`

// ========== LOCAL STORAGE HELPERS ==========
function saveToStorage(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data))
  } catch (error) {
    console.error("Error saving to localStorage:", error)
  }
}

function getFromStorage(key, defaultValue = null) {
  try {
    const item = localStorage.getItem(key)
    return item ? JSON.parse(item) : defaultValue
  } catch (error) {
    console.error("Error reading from localStorage:", error)
    return defaultValue
  }
}

// ========== USER MANAGEMENT ==========
function setCurrentUser(user) {
  currentUser = user
  const sessionKey = `wa_current_user_${SESSION_ID}`
  if (user) {
    saveToStorage(sessionKey, user)
  } else {
    localStorage.removeItem(sessionKey)
  }
}

function getCurrentUser() {
  if (currentUser) return currentUser
  const sessionKey = `wa_current_user_${SESSION_ID}`
  currentUser = getFromStorage(sessionKey, null)
  return currentUser
}

function getUsers() {
  return getFromStorage("wa_users", [])
}

function setUsers(users) {
  saveToStorage("wa_users", users)
}

function updateUser(user) {
  const users = getUsers()
  const index = users.findIndex((u) => u.username === user.username)
  if (index !== -1) {
    users[index] = user
    setUsers(users)
  }
}

// ========== MESSAGE MANAGEMENT ==========
function saveMessage(message) {
  const messages = getFromStorage("wa_messages", [])
  messages.push(message)
  saveToStorage("wa_messages", messages)
}

function getMessages(username) {
  const messages = getFromStorage("wa_messages", [])
  const user = getCurrentUser()
  if (!user) return []

  return messages
    .filter((m) => (m.from === user.username && m.to === username) || (m.from === username && m.to === user.username))
    .sort((a, b) => a.timestamp - b.timestamp)
}

function getAllMessages() {
  return getFromStorage("wa_messages", [])
}

function getLastMessage(username) {
  const messages = getMessages(username)
  return messages[messages.length - 1]
}

function getUnreadCount(username) {
  const messages = getAllMessages()
  const user = getCurrentUser()
  if (!user) return 0

  return messages.filter((m) => m.from === username && m.to === user.username && !m.read).length
}

function markMessagesAsRead(username) {
  const messages = getAllMessages()
  const user = getCurrentUser()
  if (!user) return

  let hasChanges = false
  messages.forEach((message) => {
    if (message.from === username && message.to === user.username && !message.read) {
      message.read = true
      hasChanges = true
    }
  })

  if (hasChanges) {
    saveToStorage("wa_messages", messages)
  }
}

function sendMessage(text, toUsername) {
  const user = getCurrentUser()
  if (!user || !text.trim()) return

  const message = {
    id: Date.now() + Math.random(),
    from: user.username,
    to: toUsername,
    text: text.trim(),
    timestamp: Date.now(),
    read: false,
    status: "sent",
  }

  saveMessage(message)

  // Simulate message delivery
  setTimeout(() => {
    updateMessageStatus(message.id, "delivered")
  }, 1000)

  // Auto-reply simulation (30% chance)
  
}

function updateMessageStatus(messageId, status) {
  const messages = getAllMessages()
  const messageIndex = messages.findIndex((m) => m.id === messageId)
  if (messageIndex !== -1) {
    messages[messageIndex].status = status
    saveToStorage("wa_messages", messages)
  }
}

//  

// ========== STATUS MANAGEMENT ==========
function getStatuses() {
  let statuses = getFromStorage("wa_statuses", [])
  const now = Date.now()
  // Filter expired statuses (24 hours)
  statuses = statuses.filter((s) => now - s.time < 86400000)
  saveToStorage("wa_statuses", statuses)
  return statuses
}

function saveStatus(status) {
  const statuses = getStatuses()
  statuses.push(status)
  saveToStorage("wa_statuses", statuses)
}

function deleteStatus(statusTime) {
  let statuses = getStatuses()
  statuses = statuses.filter((s) => s.time !== statusTime)
  saveToStorage("wa_statuses", statuses)
}

// ========== UI RENDERING ==========
function renderMainApp() {
  const main = document.querySelector("main")
  main.innerHTML = mainAppHTML
  setupEventListeners()
  renderChatList()
  startMessagePolling()
}

function renderChatList() {
  const container = document.querySelector(".chat-container")
  const user = getCurrentUser()
  if (!container || !user) return

  const users = getUsers().filter((u) => u.username !== user.username)

  // Check if we need to update (prevent unnecessary re-renders)
  const currentMessageCount = getAllMessages().length
  if (currentMessageCount === lastMessageCount && container.children.length > 0) {
    return // No changes, skip re-render
  }
  lastMessageCount = currentMessageCount

  container.innerHTML = ""

  if (users.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; padding: 40px; color: #667781;">
        <i class="fa-solid fa-users" style="font-size: 2rem; margin-bottom: 15px; opacity: 0.5;"></i>
        <p>No contacts yet. Create more accounts to start chatting!</p>
      </div>
    `
    return
  }

  users.forEach((u) => {
    const lastMessage = getLastMessage(u.username)
    const unreadCount = getUnreadCount(u.username)

    const tab = document.createElement("div")
    tab.className = "chat-tab"
    tab.dataset.username = u.username

    const lastMessageText = lastMessage
      ? (lastMessage.from === user.username ? "You: " : "") +
        (lastMessage.text.length > 30 ? lastMessage.text.substring(0, 30) + "..." : lastMessage.text)
      : "No messages yet"

    tab.innerHTML = `
      <div class="chat-left">
        <img class="profile-pic" src="${u.pic}" alt="Profile Picture" />
        <div class="chat-content">
          <div class="chat-username">${u.name}</div>
          <div class="chat-message">
            ${lastMessage && lastMessage.from === user.username ? '<i class="fas fa-check"></i>' : ""}
            ${lastMessageText}
          </div>
        </div>
      </div>
      <div class="chat-right">
        <div class="chat-time">${lastMessage ? formatTime(lastMessage.timestamp) : ""}</div>
        ${unreadCount > 0 ? `<div class="unread-count">${unreadCount}</div>` : ""}
      </div>
    `

    tab.onclick = () => openChat(u.username)
    container.appendChild(tab)
  })

  // Update active chat tab
  if (activeChat) {
    updateActiveChatTab(activeChat)
  }
}

function openChat(username) {
  const users = getUsers()
  const user = users.find((u) => u.username === username)
  if (!user) return

  activeChat = username
  markMessagesAsRead(username)

  const chatWindow = document.querySelector(".chat-window")
  if (chatWindow) {
    chatWindow.innerHTML = chatWindowHTML

    // Update header info
    const profilePic = chatWindow.querySelector(".chat-window-profile-pic")
    const profileName = chatWindow.querySelector(".chat-window-profile-name")
    const profileStatus = chatWindow.querySelector(".chat-window-profile-status")

    if (profilePic) profilePic.src = user.pic
    if (profileName) profileName.textContent = user.name
    if (profileStatus) profileStatus.textContent = user.status || "Online"

    // Setup message form
    const messageForm = document.getElementById("message-form")
    const messageInput = document.getElementById("message-input")

    if (messageForm) {
      messageForm.onsubmit = (e) => {
        e.preventDefault()
        const text = messageInput.value.trim()
        if (text) {
          sendMessage(text, username)
          messageInput.value = ""
          loadChatMessages(username)
          renderChatList()
        }
      }
    }

    if (messageInput) {
      messageInput.oninput = handleTyping
      messageInput.focus()
    }

    loadChatMessages(username)
  }

  updateActiveChatTab(username)
}

function loadChatMessages(username) {
  const messages = getMessages(username)
  const container = document.getElementById("chat-messages-container")
  if (!container) return

  container.innerHTML = ""

  messages.forEach((message) => {
    const messageEl = createMessageElement(message)
    container.appendChild(messageEl)
  })

  // Scroll to bottom
  container.scrollTop = container.scrollHeight
}

function createMessageElement(message) {
  const user = getCurrentUser()
  const isSent = message.from === user.username

  const messageDiv = document.createElement("div")
  messageDiv.className = `message ${isSent ? "message-sent" : "message-received"}`

  const timeStr = formatTime(message.timestamp)
  const statusIcon = isSent ? getStatusIcon(message.status) : ""

  messageDiv.innerHTML = `
    <div class="message-text">${escapeHtml(message.text)}</div>
    <div class="message-time">
      ${timeStr}
      ${statusIcon}
    </div>
  `

  return messageDiv
}

function updateActiveChatTab(username) {
  const chatTabs = document.querySelectorAll(".chat-tab")
  chatTabs.forEach((tab) => {
    tab.classList.remove("active")
    if (tab.dataset.username === username) {
      tab.classList.add("active")
    }
  })
}

function handleTyping() {
  const statusEl = document.querySelector(".chat-window-profile-status")
  if (statusEl && activeChat) {
    statusEl.textContent = "typing..."
    statusEl.classList.add("typing")

    clearTimeout(typingTimeout)
    typingTimeout = setTimeout(() => {
      const users = getUsers()
      const user = users.find((u) => u.username === activeChat)
      if (user && statusEl) {
        statusEl.textContent = user.status || "Online"
        statusEl.classList.remove("typing")
      }
    }, 2000)
  }
}

// ========== STATUS RENDERING ==========
function renderStatuses() {
  const statusList = document.querySelector(".status-list")
  if (!statusList) return

  const statuses = getStatuses()
  const users = getUsers()
  const user = getCurrentUser()

  statusList.innerHTML = ""

  if (statuses.length === 0) {
    statusList.innerHTML = `
      <div style="color:#888;text-align:center;margin-top:32px;">
        No status updates yet.
      </div>
    `
    return
  }

  statuses
    .sort((a, b) => b.time - a.time)
    .forEach((s) => {
      const statusUser = users.find((u) => u.username === s.username)
      const timeAgo = Math.floor((Date.now() - s.time) / 60000)
      const ago = timeAgo < 1 ? "Just now" : timeAgo + " min ago"
      const isOwn = user && s.username === user.username

      const statusItem = document.createElement("div")
      statusItem.className = "status-item"
      statusItem.innerHTML = `
        <img src="${statusUser ? statusUser.pic : ""}" alt="Profile" class="status-pic">
        <div class="status-info">
          <div class="status-username">${statusUser ? statusUser.name : s.username}</div>
          <div class="status-content">${s.text}</div>
          <div class="status-time">${ago}</div>
        </div>
        ${
          isOwn
            ? `<button class="delete-status-btn" data-status-time="${s.time}" title="Delete status">
          <i class="fa fa-trash"></i>
        </button>`
            : ""
        }
      `

      statusList.appendChild(statusItem)
    })

  // Add event listeners for delete buttons
  const deleteBtns = statusList.querySelectorAll(".delete-status-btn")
  deleteBtns.forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation()
      const statusTime = Number(btn.getAttribute("data-status-time"))
      deleteStatus(statusTime)
      renderStatuses()
    }
  })
}

// ========== EVENT LISTENERS ==========
function setupEventListeners() {
  // Sidebar navigation
  document.querySelectorAll(".sidebar-btn").forEach((btn) => {
    btn.onclick = () => handleSidebarClick(btn)
  })

  // Show users button
  const showUsersBtn = document.querySelector(".show-users-btn")
  const allUsersList = document.querySelector(".all-users-list")

  if (showUsersBtn && allUsersList) {
    showUsersBtn.onclick = () => {
      if (allUsersList.style.display === "none") {
        showAllUsers()
      } else {
        allUsersList.style.display = "none"
      }
    }

    // Hide users list when clicking outside
    document.addEventListener("click", (e) => {
      if (
        allUsersList.style.display === "block" &&
        !allUsersList.contains(e.target) &&
        !showUsersBtn.contains(e.target)
      ) {
        allUsersList.style.display = "none"
      }
    })
  }

  // Logout buttons
  document.querySelectorAll(".logout-btn").forEach((btn) => {
    btn.onclick = logout
  })

  // Theme selector
  const themeSelect = document.getElementById("theme-select")
  if (themeSelect) {
    themeSelect.onchange = (e) => {
      if (e.target.value === "dark") {
        document.body.classList.add("dark-mode")
        saveToStorage("wa_theme", "dark")
      } else {
        document.body.classList.remove("dark-mode")
        saveToStorage("wa_theme", "light")
      }
    }

    // Load saved theme
    const savedTheme = getFromStorage("wa_theme", "light")
    if (savedTheme === "dark") {
      document.body.classList.add("dark-mode")
      themeSelect.value = "dark"
    }
  }

  // Add status button
  const addStatusBtn = document.querySelector(".add-status-btn")
  if (addStatusBtn) {
    addStatusBtn.onclick = () => {
      const user = getCurrentUser()
      if (!user) return
      const text = prompt("Enter your status (text only):")
      if (text && text.trim()) {
        saveStatus({
          username: user.username,
          text: text.trim(),
          time: Date.now(),
        })
        renderStatuses()
      }
    }
  }
}

function handleSidebarClick(btn) {
  const tab = btn.dataset.tab

  // Update active state
  document.querySelectorAll(".sidebar-btn").forEach((b) => b.classList.remove("active"))
  btn.classList.add("active")

  // Hide all bars
  document.querySelectorAll(".chat-bar, .status-bar, .settings-bar").forEach((bar) => {
    bar.classList.add("display-none")
    bar.classList.remove("grid-active")
  })

  // Show selected bar
  const targetBar = document.querySelector(`.${tab === "chats" ? "chat" : tab}-bar`)
  if (targetBar) {
    targetBar.classList.remove("display-none")
    targetBar.classList.add("grid-active")
  }

  // Handle special cases
  if (tab === "profile") {
    showProfile()
  } else if (tab === "status") {
    renderStatuses()
    showChatPlaceholder()
  } else if (tab === "settings") {
    showSettingsWindow()
  }

  // Reset chat window if not on chats tab
  if (tab !== "chats") {
    activeChat = null
  }
}

function showAllUsers() {
  const users = getUsers()
  const user = getCurrentUser()
  const allUsersList = document.querySelector(".all-users-list")

  if (!allUsersList) return

  allUsersList.innerHTML = '<h3 style="margin:10px 0;">All Users</h3>'

  users.forEach((u) => {
    if (u.username !== user.username) {
      const userDiv = document.createElement("div")
      userDiv.className = "user-list-item"
      userDiv.style.cssText = `
        display: flex;
        align-items: center;
        cursor: pointer;
        padding: 8px 0;
        border-radius: 8px;
        transition: background-color 0.2s ease;
      `
      userDiv.innerHTML = `
        <img src="${u.pic}" alt="Profile" style="width:36px;height:36px;border-radius:50%;margin-right:10px;">
        <span style="font-weight:600;">${u.name}</span>
      `
      userDiv.onclick = () => {
        openChat(u.username)
        allUsersList.style.display = "none"
      }
      userDiv.onmouseover = () => {
        userDiv.style.backgroundColor = "rgba(79, 140, 255, 0.1)"
      }
      userDiv.onmouseout = () => {
        userDiv.style.backgroundColor = "transparent"
      }
      allUsersList.appendChild(userDiv)
    }
  })

  allUsersList.style.cssText = `
    position: absolute;
    top: 60px;
    left: 50%;
    transform: translateX(-50%);
    background: var(--background, #fff);
    border: 1px solid #ccc;
    border-radius: 8px;
    box-shadow: 0 2px 8px rgba(0,0,0,0.1);
    z-index: 1000;
    min-width: 220px;
    max-height: 300px;
    overflow-y: auto;
    padding: 12px 18px;
    display: block;
  `
}

function showProfile() {
  const user = getCurrentUser()
  if (!user) return

  // Create modal overlay
  const modal = document.createElement("div")
  modal.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    width: 100vw;
    height: 100vh;
    background: rgba(0,0,0,0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 2000;
    backdrop-filter: blur(5px);
  `

  modal.innerHTML = `
    <div style="max-width:350px;margin:0 auto;background:var(--background,#fff);border-radius:12px;box-shadow:0 2px 12px rgba(0,0,0,0.12);padding:32px 24px 24px 24px;position:relative;">
      <button class="close-profile-modal" style="position:absolute;top:12px;right:12px;background:none;border:none;font-size:1.3em;cursor:pointer;color:#888;">
        <i class="fa fa-times"></i>
      </button>
      <div style="display:flex;align-items:center;gap:18px;margin-bottom:24px;">
        <img src="${user.pic}" alt="Profile Picture" style="width:80px;height:80px;border-radius:50%;object-fit:cover;">
        <div>
          <div style="font-size:1.3em;font-weight:700;">${user.name}</div>
          <div style="color:#888;font-size:1em;">${user.status || "Online"}</div>
          <div style="color:#aaa;font-size:0.95em;">@${user.username}</div>
        </div>
      </div>
      <form id="profile-edit-form" style="margin-top:18px;">
        <div style="margin-bottom:16px;">
          <label style="display:block;margin-bottom:6px;color:var(--text,#333);">Name</label>
          <input type="text" value="${user.name}" name="name" required style="width:100%;padding:8px;border:1px solid #ddd;border-radius:4px;">
        </div>
        <div style="margin-bottom:16px;">
          <label style="display:block;margin-bottom:6px;color:var(--text,#333);">Status</label>
          <input type="text" value="${user.status || "Online"}" name="status" style="width:100%;padding:8px;border:1px solid #ddd;border-radius:4px;">
        </div>
        <div style="margin-bottom:16px;">
          <label style="display:block;margin-bottom:6px;color:var(--text,#333);">Profile Picture URL</label>
          <input type="url" value="${user.pic}" name="pic" style="width:100%;padding:8px;border:1px solid #ddd;border-radius:4px;">
        </div>
        <button type="submit" style="width:100%;padding:10px;background:var(--primary,#128C7E);color:white;border:none;border-radius:4px;cursor:pointer;font-weight:600;">
          Save Changes
        </button>
      </form>
    </div>
  `

  document.body.appendChild(modal)

  // Event listeners
  modal.onclick = (e) => {
    if (e.target === modal) {
      document.body.removeChild(modal)
    }
  }

  modal.querySelector(".close-profile-modal").onclick = () => {
    document.body.removeChild(modal)
  }

  modal.querySelector("#profile-edit-form").onsubmit = (e) => {
    e.preventDefault()
    const formData = new FormData(e.target)
    const updatedUser = { ...user }
    for (const [key, value] of formData.entries()) {
      updatedUser[key] = value.trim()
    }

    updateUser(updatedUser)
    setCurrentUser(updatedUser)
    renderChatList()
    alert("Profile updated successfully!")
    document.body.removeChild(modal)
  }
}

function showSettingsWindow() {
  const chatWindow = document.querySelector(".chat-window")
  if (chatWindow) {
    chatWindow.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:center;height:100vh;background:linear-gradient(135deg, var(--background) 0%, #cbeafe 100%);">
        <div>
          <div style="display:flex;justify-content:center;align-items:center;gap:16px;padding:24px 32px 16px 32px;border-radius:1.2rem 1.2rem 0 0;">
            <i class="fa-solid fa-gear" style="font-size:2rem;color:var(--secondary);background:#fff;border-radius:50%;padding:10px;"></i>
            <span style="font-size:1.5rem;font-weight:700;color:#fff;letter-spacing:1px;">Settings</span>
          </div>
          <div style="border-radius:0 0 1.2rem 1.2rem;box-shadow:0 2px 12px rgba(56, 232, 255, 0.06);padding:32px 32px 24px 32px;color:var(--text);font-size:1.08rem;">
            <p style="margin:0;line-height:1.6;color:var(--text);">Here you can change your preferences and account settings.</p>
          </div>
        </div>
      </div>
    `
  }
}

function showChatPlaceholder() {
  const chatWindow = document.querySelector(".chat-window")
  if (chatWindow) {
    chatWindow.innerHTML = `
      <div class="chat-info-placeholder">
        <i class="fa-solid fa-comments"></i>
        <h2>Welcome to WhatsApp Clone</h2>
        <p>Select a chat from the left to start messaging.</p>
      </div>
    `
  }
}

// ========== MESSAGE POLLING ==========
function startMessagePolling() {
  if (messagePollingInterval) {
    clearInterval(messagePollingInterval)
  }

  // Reduced polling frequency to prevent flickering (every 5 seconds)
  messagePollingInterval = setInterval(() => {
    if (activeChat) {
      const currentMessages = getMessages(activeChat)
      const container = document.getElementById("chat-messages-container")

      // Only update if there are actually new messages
      if (container && currentMessages.length !== container.children.length) {
        loadChatMessages(activeChat)
      }
    }

    // Only re-render chat list if message count changed
    const currentMessageCount = getAllMessages().length
    if (currentMessageCount !== lastMessageCount) {
      renderChatList()
    }
  }, 5000)
}

// ========== UTILITY FUNCTIONS ==========
function formatTime(timestamp) {
  const date = new Date(timestamp)
  const now = new Date()

  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
  } else {
    return date.toLocaleDateString()
  }
}

function getStatusIcon(status) {
  switch (status) {
    case "sent":
      return '<span class="message-status sent"><i class="fa-solid fa-check"></i></span>'
    case "delivered":
      return '<span class="message-status delivered"><i class="fa-solid fa-check-double"></i></span>'
    case "read":
      return '<span class="message-status read"><i class="fa-solid fa-check-double"></i></span>'
    default:
      return ""
  }
}

function escapeHtml(text) {
  const div = document.createElement("div")
  div.textContent = text
  return div.innerHTML
}

function logout() {
  // Clear only this session's data
  const sessionKey = `wa_current_user_${SESSION_ID}`
  localStorage.removeItem(sessionKey)

  // Clear intervals
  if (messagePollingInterval) {
    clearInterval(messagePollingInterval)
    messagePollingInterval = null
  }

  if (typingTimeout) {
    clearTimeout(typingTimeout)
    typingTimeout = null
  }

  // Reset state
  currentUser = null
  activeChat = null
  lastMessageCount = 0

  // Show auth modal
  showAuth("login")
}

// ========== AUTHENTICATION ==========
function showAuth(type = "login") {
  const authModal = document.getElementById("auth-modal")
  const authTitle = document.getElementById("auth-title")
  const signupFieldsDiv = document.getElementById("signup-fields")
  const loginFieldsDiv = document.getElementById("login-fields")
  const authSubmit = document.getElementById("auth-submit")
  const authError = document.getElementById("auth-error")

  authModal.style.display = "flex"
  document.body.classList.add("auth-active")

  // Get all input elements within signup and login fields
  const signupInputs = signupFieldsDiv.querySelectorAll("input")
  const loginInputs = loginFieldsDiv.querySelectorAll("input")

  if (type === "signup") {
    authTitle.textContent = "Sign Up"
    signupFieldsDiv.style.display = ""
    loginFieldsDiv.style.display = "none"
    authSubmit.textContent = "Sign Up"
    document.getElementById("auth-toggle-text").innerHTML =
      'Already have an account? <a href="#" id="toggle-auth">Login</a>'

    // Set required for signup inputs, remove for login inputs
    signupInputs.forEach((input) => {
      if (input.id !== "signup-pic") {
        // signup-pic is optional
        input.setAttribute("required", "required")
      }
    })
    loginInputs.forEach((input) => input.removeAttribute("required"))
  } else {
    // type === "login"
    authTitle.textContent = "Login"
    signupFieldsDiv.style.display = "none"
    loginFieldsDiv.style.display = ""
    authSubmit.textContent = "Login"
    document.getElementById("auth-toggle-text").innerHTML =
      'Don\'t have an account? <a href="#" id="toggle-auth">Sign Up</a>'

    // Set required for login inputs, remove for signup inputs
    loginInputs.forEach((input) => input.setAttribute("required", "required"))
    signupInputs.forEach((input) => input.removeAttribute("required"))
  }

  authError.style.display = "none"

  // Re-attach toggle event
  document.getElementById("toggle-auth").onclick = (e) => {
    e.preventDefault()
    showAuth(type === "signup" ? "login" : "signup")
  }
}

function hideAuth() {
  const authModal = document.getElementById("auth-modal")
  authModal.style.display = "none"
  document.body.classList.remove("auth-active")
}

function handleAuth(e) {
  e.preventDefault()
  const authTitle = document.getElementById("auth-title")
  const authError = document.getElementById("auth-error")

  if (authTitle.textContent === "Sign Up") {
    // Sign up
    const name = document.getElementById("signup-name").value.trim()
    const username = document.getElementById("signup-username").value.trim()
    const password = document.getElementById("signup-password").value
    const pic =
      document.getElementById("signup-pic").value.trim() ||
      `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=4f8cff&color=fff&size=200`

    if (!name || !username || !password) {
      authError.textContent = "All fields are required!"
      authError.style.display = "block"
      return
    }

    const users = getUsers()
    if (users.some((u) => u.username === username)) {
      authError.textContent = "Username already exists!"
      authError.style.display = "block"
      return
    }

    const user = {
      name,
      username,
      password,
      pic,
      status: "Hey there! I am using WhatsApp.",
    }

    users.push(user)
    setUsers(users)
    setCurrentUser(user)
    hideAuth()
    renderMainApp()
  } else {
    // Login
    const username = document.getElementById("login-username").value.trim()
    const password = document.getElementById("login-password").value
    const users = getUsers()
    const user = users.find((u) => u.username === username && u.password === password)

    if (!user) {
      authError.textContent = "Invalid username or password!"
      authError.style.display = "block"
      return
    }

    setCurrentUser(user)
    hideAuth()
    renderMainApp()
  }
}

// ========== INITIALIZATION ==========
document.addEventListener("DOMContentLoaded", () => {
  // Setup auth form
  const authForm = document.getElementById("auth-form")
  if (authForm) {
    authForm.onsubmit = handleAuth
  }

  // Check if user is already logged in for this session
  const user = getCurrentUser()
  if (user) {
    hideAuth()
    renderMainApp()
  } else {
    showAuth("login") // Ensure initial state correctly sets required attributes
  }

  // Load saved theme
  const savedTheme = getFromStorage("wa_theme", "light")
  if (savedTheme === "dark") {
    document.body.classList.add("dark-mode")
  }
})

// ========== PAGE VISIBILITY HANDLING ==========
document.addEventListener("visibilitychange", () => {
  if (document.hidden && messagePollingInterval) {
    clearInterval(messagePollingInterval)
    messagePollingInterval = null
  } else if (!document.hidden && getCurrentUser()) {
    startMessagePolling()
  }
})

// ========== WINDOW UNLOAD CLEANUP ==========
window.addEventListener("beforeunload", () => {
  if (messagePollingInterval) {
    clearInterval(messagePollingInterval)
  }
  if (typingTimeout) {
    clearTimeout(typingTimeout)
  }
})

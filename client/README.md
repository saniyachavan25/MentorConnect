# MentorConnect
### Learn Together. Build Together.

**MentorConnect** is a collaborative mentoring platform designed to connect mentors and students in one digital environment. It enables users to create and join mentoring sessions, communicate in real time, collaborate through a shared code editor, and interact through live communication features.

---

## 1. Project Overview

MentorConnect aims to make online mentoring easier, more interactive, and more accessible.

The platform provides a collaborative environment where mentors can create learning sessions and students can join using a session code. Users can communicate, exchange messages, and work together on coding activities.

## 2. Problem Statement

Traditional online mentoring often requires switching between multiple applications for communication, coding, and collaboration.

MentorConnect addresses this problem by bringing essential mentoring and collaboration features together in a single platform.

## 3. Project Objectives

- Connect mentors and students through an online platform.
- Enable mentors to create and manage mentoring sessions.
- Allow students to join sessions using unique session codes.
- Provide real-time messaging.
- Enable collaborative coding through a shared code editor.
- Support interactive online mentoring and communication.
- Provide secure user authentication.

## 4. Key Features

- **User Authentication:** Secure registration and login using Supabase.
- **Role Selection:** Separate Mentor and Student experiences.
- **Session Management:** Mentors can create and manage sessions.
- **Session Joining:** Students can join using a session code.
- **Real-Time Chat:** Instant communication between session participants.
- **Shared Code Editor:** Collaborative coding environment.
- **Code Synchronization:** Share code changes between participants.
- **Language Synchronization:** Synchronize the selected programming language.
- **Live Communication:** WebRTC-based communication features.
- **Session Persistence:** Store session-related information and messages.
- **Responsive Interface:** Modern interface designed for convenient use.

## 5. Technology Stack

| Component | Technology |
|---|---|
| Frontend | React.js |
| Build Tool | Vite |
| Styling | CSS3 |
| Backend | Node.js |
| Backend Framework | Express.js |
| Real-Time Communication | Socket.IO |
| Video Communication | WebRTC |
| Authentication | Supabase Auth |
| Database | Supabase |
| Deployment - Frontend | Vercel |
| Deployment - Backend | Render |
| Version Control | Git and GitHub |

## 6. System Architecture

MentorConnect follows a client-server architecture.

**Frontend:**
- Built using React.js and Vite.
- Provides the user interface and interactive features.
- Communicates with the backend through HTTP APIs and Socket.IO.

**Backend:**
- Built using Node.js and Express.js.
- Handles session-related operations and server-side authentication.
- Uses Socket.IO for real-time communication.

**Database and Authentication:**
- Supabase provides user authentication and database services.
- Session information and messages are stored using Supabase.

**Real-Time Communication:**
- Socket.IO supports real-time chat and collaborative updates.
- WebRTC supports live peer-to-peer communication features.

## 7. Project Structure
MentorConnect/
│
├── client/
│   ├── src/
│   ├── package.json
│   └── ...
│
├── server/
│   ├── server.js
│   └── package.json
│
├── README.md          
├── .gitignore
└── ...


## 8. Installation and Setup

### Prerequisites

Install the following:

- Node.js
- npm
- Git
- A Supabase account

### Step 1: Clone the Repository

```bash
git clone https://github.com/saniyachavan25/MentorConnect.git
```

### Step 2: Navigate to the Project

```bash
cd MentorConnect
```

### Step 3: Install Backend Dependencies

```bash
cd server
npm install
```

Create a `.env` file inside the `server` folder:

```env
PORT=5000
SUPABASE_URL=your_supabase_project_url
SUPABASE_SECRET_KEY=your_supabase_secret_key
CLIENT_URL=http://localhost:5173
```

### Step 4: Start the Backend

```bash
node server.js
```

The backend will run on the configured port.

### Step 5: Install Frontend Dependencies

Open another terminal:

```bash
cd MentorConnect/client
npm install
```

Create a `.env` file inside the `client` folder:

```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key
```

### Step 6: Start the Frontend

```bash
npm run dev
```

Open the local URL displayed in the terminal, usually:

```text
http://localhost:5173
```

**Important:** Use your own Supabase project credentials. Never upload secret keys or `.env` files to GitHub.

## 9. Live Deployment

The project is deployed using:

**Frontend — Vercel**

https://mentor-connect-iwzj.vercel.app

**Backend — Render**

https://mentorconnect-bzps.onrender.com

## 10. Testing

The following application features have been tested:

- User registration and login.
- Mentor and Student role selection.
- Session creation.
- Joining sessions using session codes.
- Real-time messaging.
- Shared code editor.
- Code synchronization.
- Session communication.
- Session management.
- Frontend and backend connectivity.
- Live deployment functionality.

## 11. Future Scope

- Add screen-sharing capabilities.
- Introduce mentor ratings and reviews.
- Add session scheduling and reminders.
- Provide learning progress tracking.
- Introduce session recordings where appropriate.
- Improve collaboration and learning analytics.

## 12. Conclusion

MentorConnect provides an integrated environment for online mentoring and collaborative learning. By combining authentication, session management, real-time communication, and collaborative coding, the platform aims to make digital learning more interactive and accessible.

The project demonstrates the practical application of modern web technologies, full-stack development, database integration, and real-time communication.

## 13. Project Links

- **Live Application:** https://mentor-connect-iwzj.vercel.app
- **GitHub Repository:** https://github.com/saniyachavan25/MentorConnect
- **Backend Service:** https://mentorconnect-bzps.onrender.com

---

**Project Name:** MentorConnect  
**Project Category:** Full-Stack Web Application  
**Project Status:** Successfully Deployed and Tested
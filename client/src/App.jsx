import Auth from "./Auth";
import { supabase } from "./supabase";
import { useState, useEffect, useRef } from "react";
import { io } from "socket.io-client";
import Editor from "@monaco-editor/react";

import {
  Video,
  Code2,
  MessageCircle,
  Users,
  ArrowRight,
  GraduationCap,
  Sparkles,
  ShieldCheck,
  Zap,
  Plus,
  LogIn,
  Copy,
  CheckCircle2,
  Wifi,
  WifiOff,
} from "lucide-react";

import "./App.css";

const API_BASE_URL =
  import.meta.env.VITE_API_URL || "https://mentorconnect-bzps.onrender.com";

function App() {
  const [role, setRole] = useState("student");
  const [sessionCode, setSessionCode] = useState("");
  const [activeSession, setActiveSession] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  const [socket, setSocket] = useState(null);
  const [connectionStatus, setConnectionStatus] =
    useState("Disconnected");
  const [participants, setParticipants] = useState(1);

  const [code, setCode] = useState(
    "// Start coding together..."
  );
  const [language, setLanguage] = useState("javascript");

  const [authUser, setAuthUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [messages, setMessages] = useState([]);
  const [messageInput, setMessageInput] = useState("");
  const [sessionEnded, setSessionEnded] = useState(false);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [peerConnection, setPeerConnection] = useState(null);

  const [isMicOn, setIsMicOn] = useState(true);
  const [isCameraOn, setIsCameraOn] = useState(true);
  const [isCallActive, setIsCallActive] = useState(false);

  const peerConnectionRef = useRef(null);
  const localStreamRef = useRef(null);
  const pendingCandidatesRef = useRef([]);
  const activeSessionRef = useRef("");
  const socketRef = useRef(null);
useEffect(() => {
  const chatBox = document.querySelector(".chat-messages");

  if (chatBox) {
    chatBox.scrollTop = chatBox.scrollHeight;
  }
}, [messages]);
  // Get the current access token
  const getAccessToken = async () => {
    const { data, error } =
      await supabase.auth.getSession();

    if (error) throw error;

    const token = data?.session?.access_token;

    if (!token) {
      throw new Error("Please log in again.");
    }

    return token;
  };

  // Authenticated API request helper
  const authenticatedFetch = async (url, options = {}) => {
    const token = await getAccessToken();

    const response = await fetch(url, {
      ...options,
      headers: {
        ...options.headers,
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
    });

    return response;
  };

  // Flexible mentor/student switching
  const switchRole = (nextRole) => {
    setRole(nextRole);

    if (authUser?.id) {
      localStorage.setItem(
        `mentorconnect-mode:${authUser.id}`,
        nextRole
      );
    }

    setError("");
  };

  // Restore login, selected mode and active session
useEffect(() => {
  let mounted = true;

  const restoreUser = (user) => {
    setAuthUser(user);

    if (user) {
      const savedRole = localStorage.getItem(
        `mentorconnect-mode:${user.id}`
      );

      setRole(savedRole === "mentor" ? "mentor" : "student");

      const savedRoom = localStorage.getItem(
        `mentorconnect-active-session:${user.id}`
      );

      if (savedRoom) {
        setActiveSession(savedRoom);
        activeSessionRef.current = savedRoom;
        setSessionCode(savedRoom);
        setSessionEnded(false);
      }
    } else {
      setActiveSession("");
      activeSessionRef.current = "";
      setSessionCode("");
      setMessages([]);
      localStorage.removeItem("mentorconnect-active-session");
    }
  };

  const loadSession = async () => {
    try {
      const { data, error: sessionError } =
        await supabase.auth.getSession();

      if (!mounted) return;

      if (sessionError) {
        setError(sessionError.message);
      }

      restoreUser(data?.session?.user ?? null);
    } catch (err) {
      if (mounted) setError(err.message);
    } finally {
      if (mounted) setAuthLoading(false);
    }
  };

  loadSession();

  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((_event, session) => {
    if (!mounted) return;

    restoreUser(session?.user ?? null);
    setAuthLoading(false);
  });

  return () => {
    mounted = false;
    subscription.unsubscribe();
  };
}, []);
  // Authenticated Socket.IO connection
  useEffect(() => {
    if (!authUser) return;

    let cancelled = false;
    let newSocket;

    const connectSocket = async () => {
      try {
        const token = await getAccessToken();

        if (cancelled) return;

        newSocket = io(API_BASE_URL, {
          auth: {
            token,
          },
          autoConnect: false,
        });

        socketRef.current = newSocket;

        newSocket.on("connect", async () => {
  setConnectionStatus("Connected");
  console.log("Socket connected:", newSocket.id);

  const savedRoom = localStorage.getItem(
    `mentorconnect-active-session:${authUser.id}`
  );

  if (!savedRoom) return;

  let sessionIsInactive = false;

  try {
    const response = await authenticatedFetch(
      `${API_BASE_URL}/api/sessions/join`,
      {
        method: "POST",
        body: JSON.stringify({ roomId: savedRoom }),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      sessionIsInactive = response.status === 404;
      throw new Error(data.message || "Could not restore the session.");
    }

    if (newSocket.connected) {
      setActiveSession(savedRoom);
      activeSessionRef.current = savedRoom;
      setSessionCode(savedRoom);
      setSessionEnded(false);

      newSocket.emit("join-room", savedRoom);
    }
  } catch (err) {
    console.error("Session restore failed:", err);

    // Keep the saved room on temporary network/auth failures.
    if (sessionIsInactive) {
      localStorage.removeItem(
        `mentorconnect-active-session:${authUser.id}`
      );
      setActiveSession("");
      activeSessionRef.current = "";
      setSessionCode("");
    }

    setError(
      sessionIsInactive
        ? "Your previous session has ended. Please join another session."
        : "Could not reconnect to your session. Your room is saved; refresh or try again."
    );
  }
});

        newSocket.on("disconnect", () => {
          setConnectionStatus("Disconnected");
        });

        newSocket.on("connect_error", (err) => {
          console.error("Socket authentication error:", err);
          setConnectionStatus("Disconnected");
          setError("Connection failed. Please log in again.");
        });

        newSocket.on("room-error", (message) => {
          setError(message);
        });

        newSocket.on("user-joined", () => {
          setParticipants((prev) => prev + 1);
        });

        newSocket.on("user-left", () => {
          setParticipants((prev) =>
            Math.max(1, prev - 1)
          );
        });

        newSocket.on("code-update", (updatedCode) => {
          setCode(updatedCode);
        });

        newSocket.on("language-update", (updatedLanguage) => {
          setLanguage(updatedLanguage);
        });

        newSocket.on("chat-history", (history) => {
          if (!Array.isArray(history)) return;

          const restoredMessages = history
            .map((item) => item?.message ?? item)
            .filter(
              (item) =>
                item &&
                typeof item === "object" &&
                typeof item.text === "string"
            );

          setMessages(restoredMessages);
        });

        newSocket.on("receive-message", (newMessage) => {
          setMessages((prev) => [...prev, newMessage]);
        });

        newSocket.on("session-ended", (message) => {
          if (authUser?.id) {
  localStorage.removeItem(
    `mentorconnect-active-session:${authUser.id}`
  );
}
  endCall();

  setActiveSession("");
  activeSessionRef.current = "";

  setSessionCode("");
  setCode("// Start coding together...");
  setLanguage("javascript");

  setParticipants(1);
  setMessageInput("");

  setSessionEnded(true);

  setError(
    message || "The session has ended."
  );
});

        newSocket.on("webrtc-offer", async (offer) => {
          try {
            let stream = localStreamRef.current;

            if (!stream) {
              stream =
                await navigator.mediaDevices.getUserMedia({
                  video: true,
                  audio: true,
                });

              localStreamRef.current = stream;
              setLocalStream(stream);
              setIsCallActive(true);
            }

            if (peerConnectionRef.current) {
              peerConnectionRef.current.close();
              peerConnectionRef.current = null;
            }

            const peer = createPeerConnection(stream);

            await peer.setRemoteDescription(
              new RTCSessionDescription(offer)
            );

            const answer = await peer.createAnswer();

            await peer.setLocalDescription(answer);

            newSocket.emit("webrtc-answer", {
              roomId: activeSessionRef.current,
              answer,
            });

            const queuedCandidates =
              pendingCandidatesRef.current;

            pendingCandidatesRef.current = [];

            for (const candidate of queuedCandidates) {
              await peer.addIceCandidate(
                new RTCIceCandidate(candidate)
              );
            }
          } catch (err) {
            console.error("WebRTC offer error:", err);

            setError(
              "Could not accept the video call."
            );
          }
        });

        newSocket.on("webrtc-answer", async (answer) => {
          try {
            const peer = peerConnectionRef.current;

            if (!peer) return;

            await peer.setRemoteDescription(
              new RTCSessionDescription(answer)
            );

            const queuedCandidates =
              pendingCandidatesRef.current;

            pendingCandidatesRef.current = [];

            for (const candidate of queuedCandidates) {
              await peer.addIceCandidate(
                new RTCIceCandidate(candidate)
              );
            }
          } catch (err) {
            console.error("WebRTC answer error:", err);
          }
        });

        newSocket.on(
          "webrtc-ice-candidate",
          async (candidate) => {
            try {
              const peer = peerConnectionRef.current;

              if (peer?.remoteDescription) {
                await peer.addIceCandidate(
                  new RTCIceCandidate(candidate)
                );
              } else {
                pendingCandidatesRef.current.push(candidate);
              }
            } catch (err) {
              console.error("ICE candidate error:", err);
            }
          }
        );

        newSocket.connect();

        setSocket(newSocket);

      } catch (err) {
        console.error("Socket setup error:", err);
        setError(err.message);
      }
    };

    connectSocket();

    return () => {
      cancelled = true;

      if (newSocket) {
        newSocket.disconnect();
      }

      socketRef.current = null;
      setSocket(null);
    };
  }, [authUser]);

  // Create a new session
  const createSession = async () => {
    try {
      if (!authUser) {
        setError("Please login first.");
        return;
      }

      const response = await authenticatedFetch(
        `${API_BASE_URL}/api/sessions`,
        {
          method: "POST",
          body: JSON.stringify({
            mentorName: authUser.email || "Mentor",
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not create session.");
      }

      const roomId = data.session.roomId;

      localStorage.setItem(
  `mentorconnect-active-session:${authUser.id}`,
  roomId
);

      setActiveSession(roomId);
      activeSessionRef.current = roomId;
      setSessionEnded(false);

      socketRef.current?.emit("join-room", roomId);

      setError("");
      setCode("// Start coding together...");
      setLanguage("javascript");
      setParticipants(1);
      setMessages([]);
      setMessageInput("");
    } catch (err) {
      setError(err.message || "Backend connection failed.");
    }
  };

  // Join an existing session
  const joinSession = async () => {
    if (!sessionCode.trim()) {
      setError("Please enter a session code.");
      return;
    }

    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}/api/sessions/join`,
        {
          method: "POST",
          body: JSON.stringify({
            roomId: sessionCode.trim(),
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Session not found.");
      }

      const roomId = data.session.roomId;

      localStorage.setItem(
        `mentorconnect-active-session:${authUser.id}`,
        roomId
      );

      setActiveSession(roomId);
      activeSessionRef.current = roomId;
      setSessionEnded(false);

      if (socketRef.current?.connected) {
        socketRef.current.emit("join-room", roomId);
      }

      setError("");
      setMessages([]);
      setMessageInput("");
    } catch (err) {
      setError(err.message || "Unable to join session.");
    }
  };

  // Synchronize code between participants
  const handleCodeChange = (value) => {
    const updatedCode = value ?? "";

    setCode(updatedCode);

    if (socketRef.current && activeSession) {
      socketRef.current.emit("code-change", {
        roomId: activeSession,
        code: updatedCode,
      });
    }
  };

  // Synchronize programming language
  const handleLanguageChange = (value) => {
    setLanguage(value);

    if (socketRef.current && activeSession) {
      socketRef.current.emit("language-change", {
        roomId: activeSession,
        language: value,
      });
    }
  };

  // Send chat message
  const sendMessage = () => {
    if (!messageInput.trim() || !activeSession || !socketRef.current) {
      return;
    }

    const newMessage = {
      id: `${socketRef.current.id}-${Date.now()}`,
      sender: role,
      text: messageInput.trim(),
      time: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
    };

    socketRef.current.emit("send-message", {
      roomId: activeSession,
      message: newMessage,
    });

    setMessageInput("");
  };

  // Start camera and microphone
  const startCamera = async () => {
    try {
      if (localStreamRef.current) return;

      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });

      localStreamRef.current = stream;
      setLocalStream(stream);
      setIsCallActive(true);
      setIsMicOn(true);
      setIsCameraOn(true);
    } catch (err) {
      console.error("Camera access error:", err);
      setError("Please allow camera and microphone access.");
    }
  };

  // Create WebRTC peer connection
  const createPeerConnection = (stream) => {
    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
    }

    const peer = new RTCPeerConnection({
      iceServers: [
        {
          urls: "stun:stun.l.google.com:19302",
        },
      ],
    });

    stream.getTracks().forEach((track) => {
      peer.addTrack(track, stream);
    });

    peer.ontrack = (event) => {
      const incomingStream = event.streams?.[0];

      if (incomingStream) {
        setRemoteStream(incomingStream);
      }
    };

    peer.onicecandidate = (event) => {
      const roomId = activeSessionRef.current;

      if (
        event.candidate &&
        roomId &&
        socketRef.current
      ) {
        socketRef.current.emit("webrtc-ice-candidate", {
          roomId,
          candidate: event.candidate,
        });
      }
    };

    peer.onconnectionstatechange = () => {
      console.log(
        "WebRTC connection state:",
        peer.connectionState
      );

      if (peer.connectionState === "failed") {
        setError(
          "Video connection failed. Please try starting the call again."
        );
      }
    };

    peerConnectionRef.current = peer;
    setPeerConnection(peer);

    return peer;
  };

  // Start video call
  const startCall = async () => {
    try {
      if (!activeSession || !socketRef.current) {
        setError("Please join a session first.");
        return;
      }

      if (peerConnectionRef.current) {
        setError("A video call is already active.");
        return;
      }

      let stream = localStreamRef.current;

      if (!stream) {
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true,
        });

        localStreamRef.current = stream;
        setLocalStream(stream);
        setIsCallActive(true);
      }

      const peer = createPeerConnection(stream);

      const offer = await peer.createOffer();

      await peer.setLocalDescription(offer);

      socketRef.current.emit("webrtc-offer", {
        roomId: activeSession,
        offer,
      });

      setError("");
      console.log("Video call offer sent.");
    } catch (err) {
      console.error("Error starting call:", err);

      setError(
        "Unable to start video call. Check camera and microphone permissions."
      );
    }
  };

  // Toggle microphone
  const toggleMicrophone = () => {
    const nextValue = !isMicOn;

    localStreamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = nextValue;
    });

    setIsMicOn(nextValue);
  };

  // Toggle camera
  const toggleCamera = () => {
    const nextValue = !isCameraOn;

    localStreamRef.current?.getVideoTracks().forEach((track) => {
      track.enabled = nextValue;
    });

    setIsCameraOn(nextValue);
  };

  // End video call and clean up media resources
  const endCall = () => {
    peerConnectionRef.current?.close();
    peerConnectionRef.current = null;

    setPeerConnection(null);

    localStreamRef.current?.getTracks().forEach((track) => {
      track.stop();
    });

    localStreamRef.current = null;

    setLocalStream(null);
    setRemoteStream(null);
    setIsCallActive(false);
    setIsMicOn(true);
    setIsCameraOn(true);

    pendingCandidatesRef.current = [];
  };

  // Copy session code
  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(activeSession);

      setCopied(true);

      setTimeout(() => {
        setCopied(false);
      }, 2000);
    } catch {
      setError("Unable to copy session code.");
    }
  };

  // End session or leave session
  const closeSession = async () => {
    const roomId = activeSession;

    if (!roomId) return;

    // The creator ends the session for everyone.
    if (role === "mentor") {
      try {
        const response = await authenticatedFetch(
          `${API_BASE_URL}/api/sessions/${encodeURIComponent(roomId)}/end`,
          { method: "POST" }
        );

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(data.message || "Could not end the session.");
        }

        // Keep the final system message visible in the chat.
        endCall();
        setActiveSession("");
        localStorage.removeItem(
  `mentorconnect-active-session:${authUser.id}`
);
        activeSessionRef.current = "";
        setSessionCode("");
        setCode("// Start coding together...");
        setLanguage("javascript");
        setParticipants(1);
        setMessageInput("");
        setSessionEnded(true);
        setError("");
      } catch (err) {
        setError(err.message || "Could not end the session. Please try again.");
      }

      return;
    }

    // A student leaves without ending the session for everyone.
    if (socketRef.current?.connected) {
      socketRef.current.emit("leave-room", roomId);
    }

    localStorage.removeItem(
      `mentorconnect-active-session:${authUser.id}`
    );

    endCall();
    setActiveSession("");
    activeSessionRef.current = "";
    setSessionCode("");
    setCode("// Start coding together...");
    setLanguage("javascript");
    setParticipants(1);
    setMessages([]);
    setMessageInput("");
    setSessionEnded(false);
    setError("");
  };

  // Logout
  const handleLogout = async () => {
    endCall();

    if (authUser?.id) {
      localStorage.removeItem(
        `mentorconnect-active-session:${authUser.id}`
      );
    }

    const { error: signOutError } = await supabase.auth.signOut();

    if (signOutError) {
      setError(signOutError.message);
    }
  };

  // Loading screen
  if (authLoading) {
    return (
      <div
        className="app"
        style={{
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
        }}
      >
        <h2>Loading MentorConnect...</h2>
      </div>
    );
  }

  // Show login/signup page when user is not authenticated
  if (!authUser) {
    return (
      <Auth
        onLogin={(user) => {
          setAuthUser(user);
          setRole(
            localStorage.getItem(`mentorconnect-mode:${user.id}`) ||
              "student"
          );
        }}
      />
    );
  }

  return (
    <div className="app">
      {/* NAVBAR */}
      <nav className="navbar">
        <div className="brand">
          <div className="brand-icon">
            <GraduationCap size={25} />
          </div>

          <span>
            Mentor<span className="brand-highlight">Connect</span>
          </span>
        </div>

        <div className="nav-links">
          <a href="#features">Features</a>
          <a href="#about">About</a>

          <button
            className="nav-button"
            onClick={() =>
              document.getElementById("workspace")?.scrollIntoView({
                behavior: "smooth",
              })
            }
          >
            Get Started <ArrowRight size={16} />
          </button>

          <button className="nav-button" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </nav>

      <main>
        {/* HERO SECTION */}
        <section className="hero">
          <div className="hero-content">
            <div className="badge">
              <Sparkles size={15} />
              <span>Learn. Collaborate. Grow.</span>
            </div>

            <h1>
              Learn Together.
              <br />
              <span>Build Together.</span>
            </h1>

            <p className="hero-description">
              Connect with mentors, collaborate on code, and learn through
              real-time video sessions. Your personal space for growth starts
              here.
            </p>

            <div className="hero-buttons">
              <button
                className="primary-button"
                onClick={() =>
                  document.getElementById("workspace")?.scrollIntoView({
                    behavior: "smooth",
                  })
                }
              >
                Start a Session <ArrowRight size={18} />
              </button>

              <a href="#features" className="secondary-button">
                Explore Features
              </a>
            </div>

            <div className="hero-stats">
              <div>
                <strong>1-on-1</strong>
                <span>Personal Learning</span>
              </div>

              <div>
                <strong>Live</strong>
                <span>Collaboration</span>
              </div>

              <div>
                <strong>Real-time</strong>
                <span>Communication</span>
              </div>
            </div>
          </div>

          <div className="hero-visual">
            <div className="visual-card main-card">
              <div className="visual-top">
                <div className="online-dot"></div>
                <span>Live Mentorship Session</span>
                <span className="live-label">LIVE</span>
              </div>

              <div className="mentor-illustration">
                <div className="person-circle mentor-circle">
                  <GraduationCap size={48} />
                </div>

                <div className="connection-line">
                  <span></span>
                  <span></span>
                  <span></span>
                </div>

                <div className="person-circle student-circle">
                  <Users size={45} />
                </div>
              </div>

              <div className="visual-bottom">
                <div>
                  <strong>Mentor</strong>
                  <small>Guiding you forward</small>
                </div>

                <Video size={22} />

                <div>
                  <strong>Student</strong>
                  <small>Learning together</small>
                </div>
              </div>
            </div>

            <div className="floating-card floating-code">
              <Code2 size={20} />
              <span>Shared Code Editor</span>
              <CheckCircle2 size={18} />
            </div>

            <div className="floating-card floating-chat">
              <MessageCircle size={20} />
              <span>Live Chat</span>
            </div>
          </div>
        </section>

        {/* FEATURES */}
        <section className="features-section" id="features">
          <div className="section-heading">
            <span className="section-label">WHAT WE OFFER</span>
            <h2>Everything you need to learn better</h2>
            <p>One platform. Multiple ways to collaborate and grow.</p>
          </div>

          <div className="feature-grid">
            <div className="feature-card">
              <div className="feature-icon purple">
                <Video size={25} />
              </div>
              <h3>Video Sessions</h3>
              <p>
                Connect face-to-face with your mentor through live video calls.
              </p>
            </div>

            <div className="feature-card">
              <div className="feature-icon blue">
                <Code2 size={25} />
              </div>
              <h3>Shared Code Editor</h3>
              <p>
                Write and edit code together in a collaborative workspace.
              </p>
            </div>

            <div className="feature-card">
              <div className="feature-icon pink">
                <MessageCircle size={25} />
              </div>
              <h3>Live Chat</h3>
              <p>
                Share messages and discuss ideas during mentoring sessions.
              </p>
            </div>

            <div className="feature-card">
              <div className="feature-icon green">
                <Users size={25} />
              </div>
              <h3>1-on-1 Learning</h3>
              <p>
                Get personalized guidance and learn at your own pace.
              </p>
            </div>
          </div>
        </section>

        {/* WORKSPACE */}
        <section className="workspace-section" id="workspace">
          <div className="section-heading">
            <span className="section-label">GET STARTED</span>
            <h2>Your learning space awaits</h2>
            <p>Choose your role and start collaborating.</p>
          </div>

          {!activeSession ? (
            <div className="workspace-card">
              <h3>How would you like to join?</h3>

              <p className="workspace-subtitle">
                Select your role to continue.
              </p>

              <div className="role-selection">
                <button
                  className={`role-card ${
                    role === "mentor" ? "selected" : ""
                  }`}
                  onClick={() => switchRole("mentor")}
                >
                  <GraduationCap size={30} />
                  <strong>I'm a Mentor</strong>
                  <span>Create and manage sessions</span>
                </button>

                <button
                  className={`role-card ${
                    role === "student" ? "selected" : ""
                  }`}
                  onClick={() => switchRole("student")}
                >
                  <Users size={30} />
                  <strong>I'm a Student</strong>
                  <span>Join a mentoring session</span>
                </button>
              </div>

              <div className="session-actions">
                {role === "mentor" && (
                  <button
                    className="primary-button action-button"
                    onClick={createSession}
                  >
                    <Plus size={19} />
                    Create New Session
                  </button>
                )}

                {role === "student" && (
                  <>
                    <div className="input-wrapper">
                      <input
                        type="text"
                        placeholder="Enter your session code"
                        value={sessionCode}
                        onChange={(e) => setSessionCode(e.target.value)}
                      />

                      <button
                        className="primary-button"
                        onClick={joinSession}
                      >
                        <LogIn size={18} />
                        Join Session
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          ) : (
            <div className="workspace-card success-card">
              <div className="success-icon">
                <CheckCircle2 size={35} />
              </div>

              <h3>Session Created / Joined!</h3>
              <p>Your session room is ready.</p>

              <div className="session-code-box">
                <span>YOUR SESSION CODE</span>
                <strong>{activeSession}</strong>

                <button onClick={copyCode}>
                  {copied ? (
                    <CheckCircle2 size={18} />
                  ) : (
                    <Copy size={18} />
                  )}

                  {copied ? "Copied" : "Copy Code"}
                </button>
              </div>

              <p className="session-note">
                Share this code with the other participant.
              </p>

              <button
                className="primary-button action-button"
                onClick={closeSession}
              >
                {role === "mentor" ? "End Session" : "Leave Session"}
              </button>
            </div>
          )}

          {error && (
            <p
              className="error-message"
              style={{ textAlign: "center" }}
            >
              {error}
            </p>
          )}
        </section>

        {/* COLLABORATIVE CODING WORKSPACE */}
        {(activeSession || sessionEnded) && (
  <section
            style={{
              maxWidth: "1100px",
              margin: "50px auto",
              padding: "25px",
              background: "#ffffff",
              borderRadius: "18px",
              boxShadow: "0 8px 35px rgba(0,0,0,0.08)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "15px",
                marginBottom: "20px",
              }}
            >
              <div>
                <h2 style={{ margin: 0 }}>
                  <Code2 size={23} style={{ verticalAlign: "middle" }} />
                  {" "}Collaborative Code Editor
                </h2>

                <p style={{ color: "#777", marginTop: "8px" }}>
                  Session: {activeSession}
                </p>
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "15px",
                }}
              >
                <span style={{ color: "#555" }}>
                  {connectionStatus === "Connected" ? (
                    <Wifi size={17} color="green" />
                  ) : (
                    <WifiOff size={17} color="red" />
                  )}
                  {" "}{connectionStatus}
                </span>

                <span style={{ color: "#555" }}>
                  <Users size={17} /> {participants}
                </span>
              </div>
            </div>

            {/* EDITOR TOOLBAR */}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "12px",
                background: "#252526",
                color: "white",
                flexWrap: "wrap",
                gap: "10px",
              }}
            >
              <select
                value={language}
                onChange={(e) => handleLanguageChange(e.target.value)}
                style={{
                  padding: "9px 14px",
                  borderRadius: "6px",
                  border: "none",
                  background: "#3c3c3c",
                  color: "white",
                }}
              >
                <option value="javascript">JavaScript</option>
                <option value="python">Python</option>
                <option value="html">HTML</option>
                <option value="css">CSS</option>
                <option value="typescript">TypeScript</option>
                <option value="json">JSON</option>
              </select>

              <span style={{ fontSize: "13px", color: "#ccc" }}>
                Live Collaborative Editor
              </span>
            </div>

            {/* MONACO EDITOR */}
            <Editor
              height="450px"
              language={language}
              theme="vs-dark"
              value={code}
              onChange={handleCodeChange}
              options={{
                minimap: { enabled: false },
                fontSize: 15,
                automaticLayout: true,
                scrollBeyondLastLine: false,
                wordWrap: "on",
                padding: { top: 15 },
              }}
            />

            <div
              style={{
                padding: "10px 15px",
                background: "#f4f4f5",
                display: "flex",
                justifyContent: "space-between",
                fontSize: "13px",
                color: "#555",
              }}
            >
              <span>MentorConnect Editor</span>
              <span>{language.toUpperCase()}</span>
            </div>
          </section>
        )}
{/* LIVE CHAT SECTION */}
{activeSession && (
  <section className="chat-section">

    <h2>
      <MessageCircle size={23} /> Live Chat
    </h2>

    <div className="chat-messages">
      

      {messages.length === 0 ? (
        <p>No messages yet. Start a conversation!</p>
      ) : (
        messages.map((msg) => (
          <div
            key={msg.id}
            style={{
              marginBottom: "12px",
              textAlign:
                msg.type === "system"
                  ? "center"
                  : msg.sender === role
                  ? "right"
                  : "left",
            }}
          >
            <div>
              {msg.type === "system" ? (
                <p>{msg.text}</p>
              ) : (
                <>
                  <strong>
                    {msg.sender === "mentor"
                      ? "Mentor"
                      : "Student"}
                  </strong>

                  <p>{msg.text}</p>
                  <small>{msg.time}</small>
                </>
              )}
            </div>
          </div>
        ))
      )}

    </div>

    <div className="chat-input-wrapper">

      <input
        type="text"
        placeholder="Type your message..."
        value={messageInput}
        onChange={(e) => setMessageInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            sendMessage();
          }
        }}
      />

      <button
        type="button"
        onClick={sendMessage}
        disabled={!messageInput.trim()}
      >
        Send
      </button>

    </div>

  </section>
)}

        {/* VIDEO CALLING SECTION */}
        {activeSession && (
          <section
            style={{
              maxWidth: "1100px",
              margin: "30px auto",
              padding: "25px",
              background: "#ffffff",
              borderRadius: "18px",
              boxShadow: "0 8px 35px rgba(0,0,0,0.08)",
            }}
          >
            <h2>
              <Video size={23} /> Video Calling
            </h2>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                gap: "20px",
                marginTop: "20px",
              }}
            >
              {/* Local Video */}
              <div
                style={{
                  background: "#252526",
                  borderRadius: "12px",
                  overflow: "hidden",
                }}
              >
                <video
                  autoPlay
                  muted
                  playsInline
                  ref={(video) => {
                    if (video && localStream) {
                      video.srcObject = localStream;
                    }
                  }}
                  style={{
                    width: "100%",
                    height: "280px",
                    objectFit: "cover",
                  }}
                />

                <p style={{ color: "white", padding: "10px" }}>
                  {role === "mentor" ? "Mentor (You)" : "Student (You)"}
                </p>
              </div>

              {/* Remote Video */}
              <div
                style={{
                  background: "#252526",
                  borderRadius: "12px",
                  overflow: "hidden",
                }}
              >
                <video
                  autoPlay
                  playsInline
                  ref={(video) => {
                    if (video && remoteStream) {
                      video.srcObject = remoteStream;
                    }
                  }}
                  style={{
                    width: "100%",
                    height: "280px",
                    objectFit: "cover",
                  }}
                />

                <p style={{ color: "white", padding: "10px" }}>
                  {role === "mentor" ? "Student" : "Mentor"}
                </p>
              </div>
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "center",
                flexWrap: "wrap",
                gap: "12px",
                marginTop: "20px",
              }}
            >
              {!localStream && (
                <button className="primary-button" onClick={startCamera}>
                  <Video size={18} /> Start Camera
                </button>
              )}

              {role === "mentor" && !peerConnection && (
                <button className="primary-button" onClick={startCall}>
                  <Video size={18} /> Start Video Call
                </button>
              )}

              {localStream && (
                <>
                  <button
                    className="primary-button"
                    onClick={toggleMicrophone}
                  >
                    {isMicOn ? "Mute Mic" : "Unmute Mic"}
                  </button>

                  <button
                    className="primary-button"
                    onClick={toggleCamera}
                  >
                    {isCameraOn
                      ? "Turn Camera Off"
                      : "Turn Camera On"}
                  </button>

                  <button className="primary-button" onClick={endCall}>
                    End Call
                  </button>
                </>
              )}
            </div>

            {error && (
              <p
                className="error-message"
                style={{ textAlign: "center", marginTop: "12px" }}
              >
                {error}
              </p>
            )}
          </section>
        )}

        {/* ABOUT */}
        <section className="about-section" id="about">
          <div className="about-content">
            <span className="section-label">WHY MENTORCONNECT?</span>

            <h2>
              Better connections create better learning experiences.
            </h2>

            <p>
              MentorConnect brings mentors and students together in one
              collaborative environment. Learn, communicate, and build
              projects together without switching between multiple platforms.
            </p>
          </div>

          <div className="about-points">
            <div>
              <ShieldCheck size={22} />
              <span>Simple and secure sessions</span>
            </div>

            <div>
              <Zap size={22} />
              <span>Real-time collaboration</span>
            </div>

            <div>
              <Code2 size={22} />
              <span>Developer-friendly workspace</span>
            </div>
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer>
        <div className="brand footer-brand">
          <div className="brand-icon">
            <GraduationCap size={23} />
          </div>

          <span>
            Mentor<span className="brand-highlight">Connect</span>
          </span>
        </div>

        <p>Learn Together. Build Together.</p>

        <span>
          © 2026 MentorConnect. Built for better learning.
        </span>
      </footer>
    </div>
  );
}

export default App;
require("dotenv").config();

const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");
const crypto = require("crypto");
const { createClient } = require("@supabase/supabase-js");

// =====================================
// SUPABASE CONNECTION
// =====================================

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY;

if (!supabaseUrl || !supabaseSecretKey) {
  throw new Error("Missing Supabase environment variables.");
}

const supabase = createClient(
  supabaseUrl,
  supabaseSecretKey
);

// =====================================
// SYSTEM MESSAGE
// =====================================

async function createSystemMessage(roomId, text) {
  const now = new Date();

  const systemMessage = {
    id: `system-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
    type: "system",
    sender: "system",
    text,
    timestamp: now.toISOString(),
    createdAt: now.toISOString(),
    time: now.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    }),
  };

  const { error } = await supabase
    .from("messages")
    .insert({
      room_id: roomId,
      message: systemMessage,
    });

  if (error) {
    console.error("System message save error:", error);
    throw error;
  }

  return systemMessage;
}

// =====================================
// AUTHENTICATION
// =====================================

async function verifyAccessToken(token) {
  if (!token) {
    throw new Error("Missing access token.");
  }

  const { data, error } =
    await supabase.auth.getUser(token);

  if (error || !data?.user) {
    throw new Error("Invalid or expired access token.");
  }

  return {
    id: data.user.id,
    email: data.user.email,
    name:
      data.user.user_metadata?.full_name ||
      data.user.user_metadata?.name ||
      data.user.email?.split("@")[0] ||
      "Participant",
  };
}

async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || "";

    const token = header.startsWith("Bearer ")
      ? header.slice(7)
      : "";

    req.user = await verifyAccessToken(token);

    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Authentication required. Please log in again.",
    });
  }
}

// =====================================
// EXPRESS SERVER
// =====================================

const app = express();
const server = http.createServer(app);

// =====================================
// PRODUCTION CORS CONFIGURATION
// =====================================

const allowedOrigins = [
  "http://localhost:5173",
  "https://mentor-connect-iwzj.vercel.app",
  ...(process.env.CLIENT_URL || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
];

const corsOptions = {
  origin: (origin, callback) => {
    const isVercelDeployment =
      /^https:\/\/mentor-connect-[a-z0-9-]+\.vercel\.app$/.test(
        origin || ""
      );

    if (
      !origin ||
      allowedOrigins.includes(origin) ||
      isVercelDeployment
    ) {
      return callback(null, true);
    }

    return callback(new Error("Origin not allowed by CORS."));
  },
  methods: [
    "GET",
    "POST",
    "PUT",
    "PATCH",
    "DELETE",
    "OPTIONS",
  ],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
  ],
};

app.use(cors(corsOptions));

app.use(express.json());

// =====================================
// SOCKET.IO
// =====================================

const io = new Server(server, {
  cors: corsOptions,
});

// Authenticate Socket.IO connections
io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;

    if (!token) {
      throw new Error("Access token is missing.");
    }

    socket.user = await verifyAccessToken(token);

    console.log("Socket authentication successful:", socket.user.id);

    next();
  } catch (error) {
    console.error("SOCKET AUTH FAILURE:", error.message);

    next(new Error(error.message || "Authentication failed."));
  }
});

// =====================================
// SESSION STORAGE
// =====================================

const sessions = new Map();
const roomCodes = new Map();
const roomLanguages = new Map();

const pendingCodeSaves = new Map();
const lastCodeSaveAt = new Map();

const CODE_SAVE_THROTTLE_MS = 500;

// =====================================
// CLEAR SESSION CACHE
// =====================================

function clearSessionCache(roomId) {
  sessions.delete(roomId);
  roomCodes.delete(roomId);
  roomLanguages.delete(roomId);
  lastCodeSaveAt.delete(roomId);

  const pending = pendingCodeSaves.get(roomId);

  if (pending) {
    clearTimeout(pending);
  }

  pendingCodeSaves.delete(roomId);
}

// =====================================
// CODE SAVE THROTTLING
// =====================================

function queueCodeSave(roomId, code) {
  const elapsed =
    Date.now() - (lastCodeSaveAt.get(roomId) || 0);

  const save = async () => {
    pendingCodeSaves.delete(roomId);

    try {
      const { error } = await supabase
        .from("session_state")
        .update({
          code,
          updated_at: new Date().toISOString(),
        })
        .eq("room_id", roomId);

      if (error) {
        throw error;
      }

      lastCodeSaveAt.set(roomId, Date.now());
    } catch (error) {
      console.error("Code save error:", error);
    }
  };

  const pending = pendingCodeSaves.get(roomId);

  if (pending) {
    clearTimeout(pending);
  }

  if (elapsed >= CODE_SAVE_THROTTLE_MS) {
    save();
  } else {
    const timer = setTimeout(
      save,
      CODE_SAVE_THROTTLE_MS - elapsed
    );

    if (timer.unref) {
      timer.unref();
    }

    pendingCodeSaves.set(roomId, timer);
  }
}

// =====================================
// HEALTH CHECK
// =====================================

app.get("/", (req, res) => {
  res.send("MentorConnect Backend is Running!");
});

// =====================================
// CREATE SESSION
// Supports both frontend endpoint names
// =====================================

async function createSessionHandler(req, res) {
  try {
    const mentorName =
      req.body?.mentorName ||
      req.user.email ||
      "Mentor";

    const roomId =
      "MC-" +
      crypto.randomBytes(3).toString("hex").toUpperCase();

    const session = {
      roomId,
      mentorName,
      createdAt: new Date().toISOString(),
      active: true,
    };

    const { error: sessionError } = await supabase
      .from("sessions")
      .insert({
        room_id: roomId,
        mentor_name: mentorName,
        mentor_id: req.user.id,
        active: true,
      });

    if (sessionError) {
      throw sessionError;
    }

    const { error: stateError } = await supabase
      .from("session_state")
      .insert({
        room_id: roomId,
        code: "// Start coding together...",
        language: "javascript",
      });

    if (stateError) {
      await supabase
        .from("sessions")
        .delete()
        .eq("room_id", roomId);

      throw stateError;
    }

    sessions.set(roomId, session);

    roomCodes.set(
      roomId,
      "// Start coding together..."
    );

    roomLanguages.set(roomId, "javascript");

    return res.status(201).json({
      success: true,
      message: "Session created successfully",
      roomId,
      sessionCode: roomId,
      session,
    });
  } catch (error) {
    console.error("Create session error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create session.",
    });
  }
}

app.post(
  "/api/sessions",
  requireAuth,
  createSessionHandler
);

app.post(
  "/api/sessions/create",
  requireAuth,
  createSessionHandler
);

// =====================================
// JOIN SESSION
// =====================================

app.post(
  "/api/sessions/join",
  requireAuth,
  async (req, res) => {
    try {
      const roomId =
        req.body?.roomId?.trim().toUpperCase();

      if (!roomId) {
        return res.status(400).json({
          success: false,
          message: "Session code is required.",
        });
      }

      const { data: session, error } = await supabase
        .from("sessions")
        .select("*")
        .eq("room_id", roomId)
        .eq("active", true)
        .maybeSingle();

      if (error) throw error;

      if (!session) {
        return res.status(404).json({
          success: false,
          message: "Session not found or inactive.",
        });
      }

      sessions.set(roomId, {
        roomId: session.room_id,
        mentorName: session.mentor_name,
        createdAt: session.created_at,
        active: session.active,
      });

      return res.json({
        success: true,
        message: "Joined session successfully",
        roomId,
        session: {
          roomId: session.room_id,
          mentorName: session.mentor_name,
          createdAt: session.created_at,
          active: session.active,
        },
      });
    } catch (error) {
      console.error("Join session error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to join session.",
      });
    }
  }
);

// =====================================
// END SESSION API
// =====================================

async function endSessionHandler(req, res) {
  try {
    const roomId = (
      req.params.roomId ||
      req.body?.roomId ||
      ""
    ).trim().toUpperCase();

    if (!roomId) {
      return res.status(400).json({
        success: false,
        message: "Session code is required.",
      });
    }

    const { data, error } = await supabase
      .from("sessions")
      .update({ active: false })
      .eq("room_id", roomId)
      .eq("mentor_id", req.user.id)
      .eq("active", true)
      .select("room_id")
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      return res.status(404).json({
        success: false,
        message: "Active session not found or you are not its creator.",
      });
    }

    const systemMessage = await createSystemMessage(
      roomId,
      "The session has been ended by the creator."
    );

    io.to(roomId).emit("receive-message", systemMessage);

    io.to(roomId).emit(
      "session-ended",
      "The session creator has ended this session."
    );

    clearSessionCache(roomId);

    return res.json({
      success: true,
      message: "Session ended successfully.",
    });
  } catch (error) {
    console.error("End session error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to end session.",
    });
  }
}

app.post(
  "/api/sessions/:roomId/end",
  requireAuth,
  endSessionHandler
);

app.post(
  "/api/sessions/end",
  requireAuth,
  endSessionHandler
);
// =====================================
// SOCKET.IO EVENTS
// =====================================

io.on("connection", (socket) => {
  console.log(
    "Authenticated user connected:",
    socket.user.id
  );

  // =====================================
  // JOIN ROOM
  // =====================================

  socket.on("join-room", async (rawRoomId) => {
    try {
      const roomId = rawRoomId?.trim().toUpperCase();

      if (!roomId) {
        return socket.emit(
          "room-error",
          "Invalid session code."
        );
      }

      const { data: session, error } = await supabase
        .from("sessions")
        .select("room_id, active")
        .eq("room_id", roomId)
        .eq("active", true)
        .maybeSingle();

      if (error) throw error;

      if (!session) {
        return socket.emit(
          "room-error",
          "Invalid or inactive session."
        );
      }

      const { data: state, error: stateError } =
        await supabase
          .from("session_state")
          .select("code, language")
          .eq("room_id", roomId)
          .maybeSingle();

      if (stateError) throw stateError;

      const initialCode =
        state?.code || "// Start coding together...";

      const initialLanguage =
        state?.language || "javascript";

      sessions.set(roomId, session);
      roomCodes.set(roomId, initialCode);
      roomLanguages.set(roomId, initialLanguage);

      if (socket.rooms.has(roomId)) {
        return;
      }

      await socket.join(roomId);

      socket.emit("code-update", initialCode);
      socket.emit("language-update", initialLanguage);

      // Load previous chat history
      const {
        data: previousMessages,
        error: messageError,
      } = await supabase
        .from("messages")
        .select("message")
        .eq("room_id", roomId)
        .order("created_at", { ascending: true });

      if (messageError) throw messageError;

      socket.emit(
        "chat-history",
        (previousMessages || []).map(
          (row) => row.message
        )
      );

      const systemMessage = await createSystemMessage(
        roomId,
        `${socket.user.name} joined the session.`
      );

      socket.to(roomId).emit(
        "receive-message",
        systemMessage
      );

      socket.to(roomId).emit(
        "user-joined",
        socket.id
      );

      console.log(
        `${socket.user.name} joined ${roomId}`
      );

    } catch (error) {
      console.error("Join room error:", error);

      socket.emit(
        "room-error",
        "Unable to join session."
      );
    }
  });

  // =====================================
  // CODE SYNCHRONIZATION
  // =====================================

  const handleCodeUpdate = ({
    roomId: rawRoomId,
    code
  } = {}) => {

    const roomId = rawRoomId?.trim().toUpperCase();

    if (
      !roomId ||
      typeof code !== "string" ||
      !socket.rooms.has(roomId)
    ) {
      return;
    }

    roomCodes.set(roomId, code);

    socket.to(roomId).emit("code-update", code);

    queueCodeSave(roomId, code);
  };

  socket.on("code-update", handleCodeUpdate);
  socket.on("code-change", handleCodeUpdate);

  // =====================================
  // LANGUAGE SYNCHRONIZATION
  // =====================================

  const handleLanguageUpdate = async ({
    roomId: rawRoomId,
    language,
  } = {}) => {

    try {
      const roomId = rawRoomId?.trim().toUpperCase();

      if (
        !roomId ||
        typeof language !== "string" ||
        !socket.rooms.has(roomId)
      ) {
        return;
      }

      roomLanguages.set(roomId, language);

      socket.to(roomId).emit(
        "language-update",
        language
      );

      const { error } = await supabase
        .from("session_state")
        .update({
          language,
          updated_at: new Date().toISOString(),
        })
        .eq("room_id", roomId);

      if (error) throw error;

    } catch (error) {
      console.error("Language save error:", error);
    }
  };

  socket.on("language-update", handleLanguageUpdate);
  socket.on("language-change", handleLanguageUpdate);

  // =====================================
  // WEBRTC OFFER
  // =====================================

  socket.on(
    "webrtc-offer",
    ({ roomId, offer } = {}) => {

      if (
        roomId &&
        socket.rooms.has(roomId)
      ) {
        socket.to(roomId).emit(
          "webrtc-offer",
          offer
        );
      }
    }
  );

  // =====================================
  // WEBRTC ANSWER
  // =====================================

  socket.on(
    "webrtc-answer",
    ({ roomId, answer } = {}) => {

      if (
        roomId &&
        socket.rooms.has(roomId)
      ) {
        socket.to(roomId).emit(
          "webrtc-answer",
          answer
        );
      }
    }
  );

  // =====================================
  // WEBRTC ICE CANDIDATE
  // =====================================

  socket.on(
    "webrtc-ice-candidate",
    ({ roomId, candidate } = {}) => {

      if (
        roomId &&
        socket.rooms.has(roomId)
      ) {
        socket.to(roomId).emit(
          "webrtc-ice-candidate",
          candidate
        );
      }
    }
  );

  // =====================================
  // CHAT MESSAGES
  // =====================================

  socket.on(
    "send-message",
    async ({
      roomId: rawRoomId,
      message,
      ...rest
    } = {}) => {

      try {
        const roomId =
          rawRoomId?.trim().toUpperCase();

        const messageText =
          typeof message === "string"
            ? message
            : message?.text;

        if (
          !roomId ||
          typeof messageText !== "string" ||
          !messageText.trim() ||
          !socket.rooms.has(roomId)
        ) {
          return;
        }

        const savedMessage = {
          ...(typeof message === "object" ? message : {}),
          ...rest,
          text: messageText.trim(),
          sender:
            message?.sender ||
            rest.sender ||
            socket.user.name,
          senderId: socket.user.id,
          timestamp:
            message?.timestamp ||
            rest.timestamp ||
            new Date().toISOString(),
        };

        const { error } = await supabase
          .from("messages")
          .insert({
            room_id: roomId,
            message: savedMessage,
          });

        if (error) throw error;

        io.to(roomId).emit(
          "receive-message",
          savedMessage
        );

      } catch (error) {
        console.error("Message save error:", error);
      }
    }
  );
    // =====================================
  // LEAVE ROOM
  // =====================================

  socket.on("leave-room", async (rawRoomId) => {
    try {
      const roomId = (
        typeof rawRoomId === "string"
          ? rawRoomId
          : rawRoomId?.roomId || ""
      ).trim().toUpperCase();

      if (!roomId || !socket.rooms.has(roomId)) {
        return;
      }

      const systemMessage = await createSystemMessage(
        roomId,
        `${socket.user.name} left the session.`
      );

      socket.to(roomId).emit(
        "receive-message",
        systemMessage
      );

      socket.to(roomId).emit(
        "user-left",
        socket.id
      );

      await socket.leave(roomId);

      console.log(`${socket.user.name} left ${roomId}`);

    } catch (error) {
      console.error("Leave room error:", error);
    }
  });

  // =====================================
  // END SESSION THROUGH SOCKET
  // =====================================

  socket.on("end-session", async (rawRoomId) => {
    const roomId = rawRoomId?.trim().toUpperCase();

    if (!roomId || !socket.rooms.has(roomId)) {
      return;
    }

    try {
      const { data, error } = await supabase
        .from("sessions")
        .update({ active: false })
        .eq("room_id", roomId)
        .eq("mentor_id", socket.user.id)
        .eq("active", true)
        .select("room_id")
        .maybeSingle();

      if (error) throw error;

      if (!data) {
        socket.emit(
          "room-error",
          "Only the session creator can end this session."
        );

        return;
      }

      const systemMessage = await createSystemMessage(
        roomId,
        "The session has been ended by the creator."
      );

      io.to(roomId).emit(
        "receive-message",
        systemMessage
      );

      io.to(roomId).emit(
        "session-ended",
        "The session has ended."
      );

      clearSessionCache(roomId);

      console.log(`Session ${roomId} ended.`);

    } catch (error) {
      console.error("End session error:", error);
    }
  });

  // =====================================
  // NOTIFY WHEN SOMEONE DISCONNECTS
  // =====================================

  socket.on("disconnecting", async () => {
    for (const roomId of socket.rooms) {
      if (roomId === socket.id) continue;

      try {
        const systemMessage = await createSystemMessage(
          roomId,
          `${socket.user.name} disconnected.`
        );

        socket.to(roomId).emit(
          "receive-message",
          systemMessage
        );

        socket.to(roomId).emit(
          "user-left",
          socket.id
        );

      } catch (error) {
        console.error(
          "Disconnect notification error:",
          error
        );
      }
    }
  });

  // =====================================
  // DISCONNECT HANDLING
  // IMPORTANT: DO NOT DEACTIVATE SESSION
  // =====================================

  socket.on("disconnect", () => {
    console.log(
      "User disconnected:",
      socket.user.id
    );
  });

});

// =====================================
// START SERVER
// =====================================

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
  console.log(
    `MentorConnect server running on port ${PORT}`
  );
});
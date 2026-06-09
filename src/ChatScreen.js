import React, { useState, useEffect, useRef, useCallback } from 'react';
import { db, auth } from './firebase'; 
import { ref, push, onValue, set, update, remove } from 'firebase/database';
import CryptoJS from 'crypto-js';

const WALLPAPERS = [
  { id: 'classic', name: 'WhatsApp Teal', value: '#efeae2' },
  { id: 'dark-solid', name: 'Charcoal Black', value: '#0b141a' },
  { id: 'sunset', name: 'Sunset Glow Gradient', value: 'linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%)' },
  { id: 'matrix', name: 'Cyber Neon', value: 'linear-gradient(180deg, #141e30 0%, #243b55 100%)' }
];

const EMOJI_CATEGORIES = [
  {
    title: "Smilies & Emotions",
    list: ['😀','😃','😄','😁','😆','😅','😂','🤣','😊','😇','🙂','🙃','😉','😌','😍','🥰','😘','😗','😙','😚','😋','😛','😝','😜','🤪','🤨','🧐','🤓','😎','🥸','🤩','🥳','😏','😒','😞','😔','😟','😕','🙁','☹️','😣','😖','😫','😩','🥺','😢','😭','😤','😠','😡','🤬','🤯','😳','🥵','🥶','😱','😨','😰','😥','😓','🤗','🤔','🤭','🤫','🤥','😶','😐','😑','😬','🙄','😯','😦','😧','😮','😲','🥱','😴','🤤','😪','😵','🤐','🥴','🤢','🤮','🤧','😷','🤒','🤕']
  },
  {
    title: "Gestures & Hands",
    list: ['👋','🤚','🖐️','✋','🖖','👌','🤌','🤏','✌️','🤞','🤟','🤘','🤙','👈','👉','👆','🖕','👇','☝️','👍','👎','✊','👊','🤛','🤜','👏','🙌','👐','🤲','🤝','🙏','✍️','💅','🤳','💪']
  },
  {
    title: "Hearts & Symbols",
    list: ['❤️','🧡','💛','💚','💙','💜','🖤','🤍','🤎','💔','❤️‍🔥','❤️‍🩹','❣️','💕','💞','💓','💗','💖','💘','💝','💟','🌟','⭐','✨','⚡','💥','🔥','🌈','☀️','🌤️','⛅','🌥️','☁️','🌧️','❄️']
  }
];

// WebRTC Infrastructure Configuration (Google Free Public STUN Servers)
const iceConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19022' },
    { urls: 'stun:stun1.l.google.com:19022' },
    { urls: 'stun:stun2.l.google.com:19022' }
  ]
};

const ChatScreen = ({ handleLogout }) => {
  const [users, setUsers] = useState([]);
  const [groups, setGroups] = useState([]); 
  const [activeChat, setActiveChat] = useState(null); 
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [myDisplayName, setMyDisplayName] = useState('');
  const [myStatus, setMyStatus] = useState('Available');
  const [myProfilePic, setMyProfilePic] = useState(''); 
  const [myWallpaper, setMyWallpaper] = useState('classic'); 
  const [darkMode, setDarkMode] = useState(false);
  const [selectedMsgId, setSelectedMsgId] = useState(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  
  // Modals
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showNameModal, setShowNameModal] = useState(false);
  const [showCreateGroupModal, setShowCreateGroupModal] = useState(false);
  
  // Form States
  const [nameInput, setNameInput] = useState('');
  const [statusInput, setStatusInput] = useState('');
  const [avatarPreview, setAvatarPreview] = useState(''); 
  const [newGroupName, setNewGroupName] = useState('');
  const [selectedMembers, setSelectedMembers] = useState({}); 

  // Multi-Client Aggregators
  const [typingUsers, setTypingUsers] = useState([]);
  const [unreadCounts, setUnreadCounts] = useState({}); 
  const [peerReadTimestamps, setPeerReadTimestamps] = useState({}); 

  // BIOMETRIC SECURITY STATES
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [faceDetected, setFaceDetected] = useState(true); 
  const [cameraError, setCameraError] = useState(false);
  const [scanSpeed, setScanSpeed] = useState(0); 

  // NEW WEBRTC CALLING STATES
  const [callState, setCallState] = useState('idle'); // 'idle' | 'calling' | 'incoming' | 'connected'
  const [activeCallType, setActiveCallType] = useState(null); // 'audio' | 'video'
  const [callerName, setCallerName] = useState('');
  const [currentCallRoomId, setCurrentCallRoomId] = useState(null);

  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const profilePicInputRef = useRef(null); 
  const emojiPickerRef = useRef(null);
  const isFirstLoad = useRef(true); 
  const typingTimeoutRef = useRef(null); 
  const activeChatRef = useRef(null); 
  const videoRef = useRef(null); 
  const presenceIntervalRef = useRef(null);
  
  // WebRTC Stream References
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const localMediaStreamRef = useRef(null);
  const peerConnectionRef = useRef(null);

  const missingFaceCounterRef = useRef(0); 
  const currentUser = auth.currentUser;
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);

useEffect(() => {
  const handleResize = () => {
    setIsMobile(window.innerWidth <= 768);
  };

  window.addEventListener("resize", handleResize);

  return () => {
    window.removeEventListener("resize", handleResize);
  };
}, []);

  const getChatRoomId = (uid1, uid2) => (uid1 < uid2 ? `${uid1}_${uid2}` : `${uid2}_${uid1}`);
  const getSecretPassphrase = () => {
    if (!activeChat) return '';
    return activeChat.isGroup ? `group_seed_${activeChat.id}` : `private_seed_${getChatRoomId(currentUser.uid, activeChat.uid)}`;
  };

  useEffect(() => {
    activeChatRef.current = activeChat;
    if (activeChat && currentUser) {
      const roomId = activeChat.isGroup ? activeChat.id : getChatRoomId(currentUser.uid, activeChat.uid);
      set(ref(db, `unread_counts/${currentUser.uid}/${roomId}`), 0);
      set(ref(db, `last_read/${roomId}/${currentUser.uid}`), Date.now());
    }
  }, [activeChat, currentUser]);

  // BIOMETRIC RADAR ENGINE
  useEffect(() => {
    let streamInstance = null;

    const bootstrapPresenceEngine = async () => {
      try {
        const MODEL_URL = 'https://raw.githubusercontent.com/justadudewhohacks/face-api.js/master/weights';
        await window.faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL);
        setModelsLoaded(true);

        streamInstance = await navigator.mediaDevices.getUserMedia({ 
          video: { width: 240, height: 180, frameRate: 30 } 
        });
        
        if (videoRef.current) {
          videoRef.current.srcObject = streamInstance;
        }

        presenceIntervalRef.current = setInterval(async () => {
          if (!videoRef.current || videoRef.current.paused || videoRef.current.ended) return;
          
          const startTime = performance.now();
          const detections = await window.faceapi.detectAllFaces(
            videoRef.current, 
            new window.faceapi.TinyFaceDetectorOptions({ inputSize: 160, scoreThreshold: 0.4 })
          );
          const endTime = performance.now();
          setScanSpeed(Math.round(endTime - startTime)); 

          if (detections.length === 0) {
            missingFaceCounterRef.current += 1;
            if (missingFaceCounterRef.current >= 1 && faceDetected) {
              setFaceDetected(false); 
              setMessages([]); 
            }
          } else {
            if (!faceDetected && missingFaceCounterRef.current > 0) {
              if (activeChatRef.current && currentUser) {
                const roomId = activeChatRef.current.isGroup ? activeChatRef.current.id : getChatRoomId(currentUser.uid, activeChatRef.current.uid);
                const targetPath = activeChatRef.current.isGroup ? `group_messages/${activeChatRef.current.id}` : `private_messages/${roomId}`;
                remove(ref(db, targetPath)).catch(err => console.error(err));
              }
            }
            missingFaceCounterRef.current = 0; 
            if (!faceDetected) setFaceDetected(true);
          }
        }, 150);

      } catch (err) {
        console.error(err);
        setCameraError(true);
      }
    };

    const timer = setTimeout(() => {
      if (window.faceapi) bootstrapPresenceEngine();
    }, 1000);

    return () => {
      clearTimeout(timer);
      if (presenceIntervalRef.current) clearInterval(presenceIntervalRef.current);
      if (streamInstance) streamInstance.getTracks().forEach(track => track.stop());
    };
  }, [faceDetected, currentUser]);

  // TERMINATE CALL SESSION (Memoized with useCallback to clear ESLint warnings)
  const terminateCallSession = useCallback(async (triggerRemoteCleanup = true) => {
    setCallState('idle');
    setActiveCallType(null);

    if (localMediaStreamRef.current) {
      localMediaStreamRef.current.getTracks().forEach(track => track.stop());
      localMediaStreamRef.current = null;
    }

    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }

    if (triggerRemoteCleanup && currentCallRoomId && activeChat) {
      remove(ref(db, `calls/${activeChat.uid}`));
      remove(ref(db, `calls/${currentUser.uid}`));
      remove(ref(db, `call_signaling/${currentCallRoomId}`));
    }
    setCurrentCallRoomId(null);
  }, [currentCallRoomId, activeChat, currentUser]);

  // WEBRTC CALL LISTENER & SIGNALING ROUTER
  useEffect(() => {
    if (!currentUser) return;

    const signalingRef = ref(db, `calls/${currentUser.uid}`);
    const unsubscribeSignaling = onValue(signalingRef, async (snapshot) => {
      const data = snapshot.val();
      if (!data) return;

      if (data.status === 'offered' && callState === 'idle') {
        setCallState('incoming');
        setActiveCallType(data.type);
        setCallerName(data.callerName);
        setCurrentCallRoomId(data.roomId);
      } 
      else if (data.status === 'ended') {
        terminateCallSession(false);
      }
      else if (data.status === 'answered' && callState === 'calling') {
        if (data.answer && peerConnectionRef.current) {
          const rtcAnswer = new RTCSessionDescription(JSON.parse(data.answer));
          await peerConnectionRef.current.setRemoteDescription(rtcAnswer);
          setCallState('connected');
        }
      }
    });

    return () => unsubscribeSignaling();
  }, [currentUser, callState, terminateCallSession]);

  // CORE WEBRTC SIGNALING LOGIC FUNCTIONS
  const initiateCallSession = async (type) => {
    if (!activeChat || activeChat.isGroup) return; 
    
    const roomId = getChatRoomId(currentUser.uid, activeChat.uid);
    setCurrentCallRoomId(roomId);
    setActiveCallType(type);
    setCallState('calling');

    try {
      const constraints = { audio: true, video: type === 'video' };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      localMediaStreamRef.current = stream;
      if (localVideoRef.current) localVideoRef.current.srcObject = stream;

      const peer = new RTCPeerConnection(iceConfiguration);
      peerConnectionRef.current = peer;

      stream.getTracks().forEach(track => peer.addTrack(track, stream));

      peer.ontrack = (event) => {
        if (remoteVideoRef.current && event.streams[0]) {
          remoteVideoRef.current.srcObject = event.streams[0];
        }
      };

      peer.onicecandidate = (event) => {
        if (event.candidate) {
          push(ref(db, `call_signaling/${roomId}/callerCandidates`), JSON.stringify(event.candidate));
        }
      };

      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);

      await set(ref(db, `calls/${activeChat.uid}`), {
        roomId,
        type,
        callerId: currentUser.uid,
        callerName: myDisplayName || currentUser.email,
        status: 'offered',
        offer: JSON.stringify(offer)
      });

      onValue(ref(db, `call_signaling/${roomId}/receiverCandidates`), (snap) => {
        const candidates = snap.val();
        if (candidates) {
          Object.keys(candidates).forEach(key => {
            const candidate = new RTCIceCandidate(JSON.parse(candidates[key]));
            peer.addIceCandidate(candidate).catch(e => console.error(e));
          });
        }
      });

    } catch (err) {
      console.error("WebRTC Error initiating call:", err);
      terminateCallSession(true);
    }
  };

  const acceptIncomingCall = async () => {
    if (!currentCallRoomId) return;
    setCallState('connected');

    try {
      const constraints = { audio: true, video: activeCallType === 'video' };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      localMediaStreamRef.current = stream;
      if (localVideoRef.current) localVideoRef.current.srcObject = stream;

      const peer = new RTCPeerConnection(iceConfiguration);
      peerConnectionRef.current = peer;

      stream.getTracks().forEach(track => peer.addTrack(track, stream));

      peer.ontrack = (event) => {
        if (remoteVideoRef.current && event.streams[0]) {
          remoteVideoRef.current.srcObject = event.streams[0];
        }
      };

      peer.onicecandidate = (event) => {
        if (event.candidate) {
          push(ref(db, `call_signaling/${currentCallRoomId}/receiverCandidates`), JSON.stringify(event.candidate));
        }
      };

      onValue(ref(db, `calls/${currentUser.uid}`), async (snapshot) => {
        const data = snapshot.val();
        if (data && data.offer && !peer.remoteDescription) {
          const rtcOffer = new RTCSessionDescription(JSON.parse(data.offer));
          await peer.setRemoteDescription(rtcOffer);

          const answer = await peer.createAnswer();
          await peer.setLocalDescription(answer);

          await update(ref(db, `calls/${data.callerId}`), {
            status: 'answered',
            answer: JSON.stringify(answer)
          });
        }
      }, { onlyOnce: true });

      onValue(ref(db, `call_signaling/${currentCallRoomId}/callerCandidates`), (snap) => {
        const candidates = snap.val();
        if (candidates) {
          Object.keys(candidates).forEach(key => {
            const candidate = new RTCIceCandidate(JSON.parse(candidates[key]));
            peer.addIceCandidate(candidate).catch(e => console.error(e));
          });
        }
      });

    } catch (err) {
      console.error("WebRTC Exception during answering:", err);
      terminateCallSession(true);
    }
  };

  // PROFILE PROFILE REAL-TIME DATABASE SYNC
  useEffect(() => {
    if (!currentUser) return;
    const myProfileRef = ref(db, `users/${currentUser.uid}`);
    onValue(myProfileRef, (snapshot) => {
      const data = snapshot.val();
      if (data && data.name) {
        setMyDisplayName(data.name);
        setMyStatus(data.status || 'Available');
        setMyProfilePic(data.profilePic || '');
        setMyWallpaper(data.wallpaper || 'classic');
        setNameInput(data.name);
        setStatusInput(data.status || 'Available');
        setAvatarPreview(data.profilePic || '');
        setShowNameModal(false);
      } else {
        setShowNameModal(true);
      }
    });
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser) return;

    const usersRef = ref(db, 'users');
    onValue(usersRef, (snapshot) => {
      const data = snapshot.val();
      if (data) {
        const usersList = Object.keys(data)
          .filter(uid => uid !== currentUser.uid)
          .map(uid => ({
            uid,
            isGroup: false,
            name: data[uid].name || data[uid].email,
            status: data[uid].status || 'Available',
            profilePic: data[uid].profilePic || ''
          }));
        setUsers(usersList);
      }
    });

    const groupsRef = ref(db, 'groups');
    onValue(groupsRef, (snapshot) => {
      const data = snapshot.val();
      if (data) {
        const groupList = Object.keys(data)
          .map(id => ({ id, isGroup: true, ...data[id] }))
          .filter(group => group.members && group.members[currentUser.uid]);
        setGroups(groupList);
      } else {
        setGroups([]);
      }
    });

    onValue(ref(db, `unread_counts/${currentUser.uid}`), (snapshot) => {
      setUnreadCounts(snapshot.val() || {});
    });
  }, [currentUser]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (emojiPickerRef.current && !emojiPickerRef.current.contains(event.target)) {
        setShowEmojiPicker(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!activeChat || !currentUser) {
      setMessages([]);
      setTypingUsers([]);
      return;
    }

    const roomId = activeChat.isGroup ? activeChat.id : getChatRoomId(currentUser.uid, activeChat.uid);
    const messagesTargetRef = ref(db, activeChat.isGroup ? `group_messages/${activeChat.id}` : `private_messages/${roomId}`);
    const typingTargetRef = ref(db, `typingStatus/${roomId}`);
    const readReceiptsRef = ref(db, `last_read/${roomId}`);
    const secretKey = activeChat.isGroup ? `group_seed_${activeChat.id}` : `private_seed_${roomId}`;

    isFirstLoad.current = true; 
    
    const unsubscribeMessages = onValue(messagesTargetRef, (snapshot) => {
      const data = snapshot.val();
      if (data) {
        const messagesList = Object.keys(data)
          .map(key => {
            const rawMsg = data[key];
            let decryptedText = "⚠️ Decryption error";
            
            if (rawMsg.isDeletedEveryone) {
              decryptedText = rawMsg.text;
            } else {
              try {
                const bytes = CryptoJS.AES.decrypt(rawMsg.text, secretKey);
                decryptedText = bytes.toString(CryptoJS.enc.Utf8) || "⚠️ Key mismatch";
              } catch (e) {
                decryptedText = "⚠️ Secure cipher blocked";
              }
            }

            return { id: key, ...rawMsg, text: decryptedText };
          })
          .filter(msg => !msg.deletedFor?.includes(currentUser.uid));
        
        if (activeChatRef.current && (activeChatRef.current.id === activeChat.id || activeChatRef.current.uid === activeChat.uid)) {
          set(ref(db, `unread_counts/${currentUser.uid}/${roomId}`), 0);
          set(ref(db, `last_read/${roomId}/${currentUser.uid}`), Date.now());
        }

        if (!isFirstLoad.current && messagesList.length > 0) {
          const lastMessage = messagesList[messagesList.length - 1];
          if (lastMessage.senderUid !== currentUser.uid) {
            const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2357/2357-84.wav');
            audio.volume = 0.4;
            audio.play().catch(e => console.log(e));
          }
        }

        setMessages(messagesList);
        isFirstLoad.current = false;
      } else {
        setMessages([]);
      }
    });

    const unsubscribeReceipts = onValue(readReceiptsRef, (snapshot) => {
      setPeerReadTimestamps(snapshot.val() || {});
    });

    const unsubscribeTyping = onValue(typingTargetRef, (snapshot) => {
      const data = snapshot.val();
      if (data) {
        const currentTyping = Object.keys(data)
          .filter(uid => uid !== currentUser.uid && data[uid].isTyping)
          .map(uid => data[uid].name);
        setTypingUsers(currentTyping);
      } else {
        setTypingUsers([]);
      }
    });

    return () => {
      unsubscribeMessages();
      unsubscribeReceipts();
      unsubscribeTyping();
      remove(ref(db, `typingStatus/${roomId}/${currentUser.uid}`));
    };
  }, [activeChat, currentUser]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleInputChange = (e) => {
    const val = e.target.value;
    setNewMessage(val);

    if (!activeChat || !currentUser) return;
    
    const roomId = activeChat.isGroup ? activeChat.id : getChatRoomId(currentUser.uid, activeChat.uid);
    const myTypingRef = ref(db, `typingStatus/${roomId}/${currentUser.uid}`);

    if (val.length > 0) {
      set(myTypingRef, { isTyping: true, name: myDisplayName || currentUser.email });
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => { remove(myTypingRef); }, 1500);
    } else {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      remove(myTypingRef);
    }
  };

  const handleEmojiClick = (emoji) => {
    const updatedText = newMessage + emoji;
    setNewMessage(updatedText);
    
    if (activeChat && currentUser) {
      const roomId = activeChat.isGroup ? activeChat.id : getChatRoomId(currentUser.uid, activeChat.uid);
      const myTypingRef = ref(db, `typingStatus/${roomId}/${currentUser.uid}`);
      set(myTypingRef, { isTyping: true, name: myDisplayName || currentUser.email });
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => { remove(myTypingRef); }, 1500);
    }
  };

  const handleDirectPhotoUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      handleSendMessage(null, reader.result, true);
    };
    reader.readAsDataURL(file);
  };

  const handleSendMessage = async (e, mediaData = null, isDirectPhoto = false) => {
    if (e) e.preventDefault();
    const textToProcess = isDirectPhoto ? mediaData : newMessage;
    if (!textToProcess || textToProcess.trim() === '' || !activeChat) return;

    try {
      const roomId = activeChat.isGroup ? activeChat.id : getChatRoomId(currentUser.uid, activeChat.uid);
      const dispatchPath = activeChat.isGroup ? `group_messages/${activeChat.id}` : `private_messages/${roomId}`;
      const secretKey = getSecretPassphrase();

      const cipherTextPayload = CryptoJS.AES.encrypt(textToProcess, secretKey).toString();

      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      remove(ref(db, `typingStatus/${roomId}/${currentUser.uid}`));

      const messageTimestamp = Date.now();

      await push(ref(db, dispatchPath), {
        text: cipherTextPayload, 
        isPhoto: isDirectPhoto,
        timestamp: messageTimestamp,
        senderUid: currentUser.uid,
        senderName: myDisplayName || currentUser.email,
        isDeletedEveryone: false
      });

      set(ref(db, `last_read/${roomId}/${currentUser.uid}`), messageTimestamp);

      if (activeChat.isGroup) {
        if (activeChat.members) {
          Object.keys(activeChat.members).forEach((memberUid) => {
            if (memberUid !== currentUser.uid) {
              const peerUnreadRef = ref(db, `unread_counts/${memberUid}/${roomId}`);
              onValue(peerUnreadRef, (snap) => {
                set(peerUnreadRef, (snap.val() || 0) + 1);
              }, { onlyOnce: true });
            }
          });
        }
      } else {
        const peerUnreadRef = ref(db, `unread_counts/${activeChat.uid}/${roomId}`);
        onValue(peerUnreadRef, (snap) => {
          set(peerUnreadRef, (snap.val() || 0) + 1);
        }, { onlyOnce: true });
      }

      if (!isDirectPhoto) setNewMessage(''); 
      setShowEmojiPicker(false);
    } catch (error) {
      console.error(error);
    }
  };

  const handleSaveName = (e) => {
    e.preventDefault();
    if (nameInput.trim() === '') return;
    set(ref(db, `users/${currentUser.uid}`), { name: nameInput, email: currentUser.email, status: 'Available', profilePic: '', wallpaper: 'classic' });
  };

  const handleProfilePicChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => setAvatarPreview(reader.result);
    reader.readAsDataURL(file);
  };

  const handleUpdateProfile = (e) => {
    e.preventDefault();
    if (nameInput.trim() === '') return;
    update(ref(db, `users/${currentUser.uid}`), { name: nameInput, status: statusInput, profilePic: avatarPreview, wallpaper: myWallpaper });
    setShowProfileModal(false);
  };

  const handleCreateGroupSubmit = async (e) => {
    e.preventDefault();
    if (newGroupName.trim() === '') return;

    const membersMap = { [currentUser.uid]: true };
    Object.keys(selectedMembers).forEach(uid => { if (selectedMembers[uid]) membersMap[uid] = true; });

    await set(push(ref(db, 'groups')), { groupName: newGroupName, createdBy: currentUser.uid, createdAt: Date.now(), members: membersMap });
    setNewGroupName('');
    setSelectedMembers({});
    setShowCreateGroupModal(false);
  };

  const deleteForMe = (msgId) => {
    const roomId = activeChat.isGroup ? activeChat.id : getChatRoomId(currentUser.uid, activeChat.uid);
    const targetPath = activeChat.isGroup ? `group_messages/${activeChat.id}/${msgId}` : `private_messages/${roomId}/${msgId}`;
    const targetMsg = messages.find(m => m.id === msgId);
    update(ref(db, targetPath), { deletedFor: [...(targetMsg.deletedFor || []), currentUser.uid] });
    setSelectedMsgId(null);
  };

  const deleteForEveryone = (msgId) => {
    const roomId = activeChat.isGroup ? activeChat.id : getChatRoomId(currentUser.uid, activeChat.uid);
    const targetPath = activeChat.isGroup ? `group_messages/${activeChat.id}/${msgId}` : `private_messages/${roomId}/${msgId}`;
    update(ref(db, targetPath), { text: "🚫 This message was deleted", isDeletedEveryone: true, isPhoto: false });
    setSelectedMsgId(null);
  };

  const renderMessageContent = (text, isDeleted) => {
    if (isDeleted) return text;
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    const match = text.match(urlRegex);
    if (match) {
      const detectedUrl = match[0];
      return (
        <div>
          <p style={{ margin: 0 }}>{text}</p>
          <a href={detectedUrl} target="_blank" rel="noopener noreferrer" style={styles.richLinkCard}>
            <div style={{fontSize: '11px', color: '#00a884', textTransform: 'uppercase', fontWeight: 'bold', marginBottom: '2px'}}>Shared Link 🌐</div>
            <div style={{fontSize: '13px', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap', color: '#53bdeb'}}>{detectedUrl}</div>
          </a>
        </div>
      );
    }
    return text;
  };

  const renderCheckmarks = (msg) => {
    if (activeChat.isGroup) {
      const memberUids = Object.keys(activeChat.members || {}).filter(id => id !== currentUser.uid);
      const readByAll = memberUids.every(uid => peerReadTimestamps[uid] && peerReadTimestamps[uid] >= msg.timestamp);
      return <span style={{ ...styles.tickStyle, color: readByAll ? '#53bdeb' : '#8696a0' }}>✓✓</span>;
    } else {
      const isRead = peerReadTimestamps[activeChat.uid] && peerReadTimestamps[activeChat.uid] >= msg.timestamp;
      return <span style={{ ...styles.tickStyle, color: isRead ? '#53bdeb' : '#8696a0' }}>✓✓</span>;
    }
  };

  const getAvatarColor = (name) => {
    const colors = ['#075e54', '#128c7e', '#34b7f1', '#25d366', '#ffb900', '#e15f41', '#b33939'];
    if (!name) return colors[0];
    let sum = 0;
    for (let i = 0; i < name.length; i++) sum += name.charCodeAt(i);
    return colors[sum % colors.length];
  };

  const currentStyles = darkMode ? darkStyles : lightStyles;
  const activeWallpaperBackground = WALLPAPERS.find(w => w.id === myWallpaper)?.value || '#efeae2';

  return (
    <div style={{...styles.whatsappContainer, ...currentStyles.bg}}>
      <video ref={videoRef} autoPlay muted playsInline style={{ display: 'none' }} />

      <style>{`
        @keyframes customPopUp { 0% { transform: scale(0.7); opacity: 0; } 100% { transform: scale(1); opacity: 1; } }
        .animated-modal { animation: customPopUp 0.25s cubic-bezier(0.34, 1.56, 0.64, 1) forwards; }
        .emoji-grid-btn { background: none; border: none; font-size: 24px; cursor: pointer; padding: 5px; display: flex; justify-content: center; align-items: center; transition: transform 0.1s ease; }
        .emoji-grid-btn:hover { background-color: rgba(0,0,0,0.08); border-radius: 8px; transform: scale(1.15); }
        .typing-bubble { display: flex; align-items: center; gap: 3px; height: 14px; margin-top: 2px;}
        .typing-dot { width: 5px; height: 5px; background-color: #00a884; border-radius: 50%; display: inline-block; animation: bounceDots 1.4s infinite ease-in-out both; }
        .typing-dot:nth-child(1) { animation-delay: -0.32s; }
        .typing-dot:nth-child(2) { animation-delay: -0.16s; }
        @keyframes bounceDots { 0%, 80%, 100% { transform: scale(0); } 40% { transform: scale(1.0); } }
        .emoji-scroll-zone::-webkit-scrollbar { width: 5px; }
        .emoji-scroll-zone::-webkit-scrollbar-thumb { background-color: rgba(0,0,0,0.2); border-radius: 4px; }
        .blur-lock-layer { backdrop-filter: blur(25px); background: rgba(11, 20, 26, 0.85); display: flex; flex-direction: column; align-items: center; justify-content: center; position: fixed; top: 0; left: 0; width: 100%; height: 100%; z-index: 99999; color: #fff; transition: all 0.4s ease; text-align: center; font-family: sans-serif; }
        .radar-pulse-glow { border: 2px dashed #00a884; width: 90px; height: 90px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 38px; animation: rotatingRadar 4s linear infinite; margin-bottom: 20px; }
        @keyframes rotatingRadar { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        .premium-gallery-trigger { background: none; border: none; cursor: pointer; display: flex; align-items: center; justify-content: center; padding: 4px; transition: transform 0.2s ease; }
        .premium-gallery-trigger:hover { transform: scale(1.15); }
        .premium-gallery-icon { transition: stroke 0.2s ease; }
        .premium-gallery-trigger:hover .premium-gallery-icon { stroke: #00a884; }
      `}</style>

      {/* BIOMETRIC LOCK OVERLAY */}
      {!faceDetected && (
        <div className="blur-lock-layer">
          <div className="radar-pulse-glow">🔒</div>
          <h2 style={{margin: '0 0 10px 0', letterSpacing: '1px'}}>SCREEN LOCKED BY RADAR</h2>
          <p style={{color: '#8696a0', fontSize: '15px', maxWidth: '400px', margin: '0 0 15px 0', padding: '0 20px'}}>
            Aapka face detect nahi ho raha hai. Privacy protection ke liye screen lock kar di gayi hai.
          </p>
          <div style={{backgroundColor: '#ea4335', padding: '8px 20px', borderRadius: '20px', fontSize: '13px', fontWeight: 'bold'}}>
            ⚠️ SECURE WIPEOUT WILL EXECUTE ON YOUR RETURN
          </div>
          <span style={{fontSize: '11px', color: '#667781', marginTop: '15px'}}>Scan Speed: {scanSpeed}ms | Camera Status: {cameraError ? "Error" : "Active"} | Models Loaded: {modelsLoaded ? "Yes" : "No"}</span>
        </div>
      )}

      {/* WEBRTC MODAL INCOMING OVERLAY */}
      {callState === 'incoming' && (
        <div style={styles.modalOverlay}>
          <div style={{...styles.modalContent, backgroundColor: '#222e35', width: '300px', padding: '30px', textAlign: 'center', color: '#fff'}} className="animated-modal">
            <div style={{fontSize: '50px', marginBottom: '10px'}}>📞</div>
            <h3 style={{margin: '0 0 5px 0'}}>{callerName}</h3>
            <p style={{color: '#8696a0', fontSize: '13px', marginTop: 0}}>Incoming WebRTC {activeCallType} Call...</p>
            <div style={{display: 'flex', gap: '20px', justifyContent: 'center', marginTop: '20px'}}>
              <button onClick={acceptIncomingCall} style={{...styles.modalBtn, backgroundColor: '#25d366', padding: '10px 24px'}}>Accept</button>
              <button onClick={() => terminateCallSession(true)} style={{...styles.modalBtn, backgroundColor: '#ea4335', padding: '10px 24px'}}>Decline</button>
            </div>
          </div>
        </div>
      )}

      {/* WEBRTC CALLING MODAL OVERLAY */}
      {callState === 'calling' && (
        <div style={styles.modalOverlay}>
          <div style={{...styles.modalContent, backgroundColor: '#222e35', width: '300px', padding: '30px', textAlign: 'center', color: '#fff'}} className="animated-modal">
            <div style={{fontSize: '50px', marginBottom: '10px', animation: 'rotatingRadar 2s infinite'}}>⚡</div>
            <h3 style={{margin: '0 0 5px 0'}}>{activeChat?.name}</h3>
            <p style={{color: '#8696a0', fontSize: '13px', marginTop: 0}}>Ringing public ICE gates...</p>
            <button onClick={() => terminateCallSession(true)} style={{...styles.modalBtn, backgroundColor: '#ea4335', marginTop: '20px', width: '80%'}}>End Outbound</button>
          </div>
        </div>
      )}

      {/* WEBRTC LIVE STREAM FLOATING BOX LAYOUT */}
      {callState === 'connected' && (
        <div style={styles.liveCallViewport}>
          {activeCallType === 'video' ? (
            <div style={{position: 'relative', width: '100%', height: '100%'}}>
              <video ref={remoteVideoRef} autoPlay playsInline style={{width: '100%', height: '100%', objectFit: 'cover', backgroundColor: '#000'}} />
              <video ref={localVideoRef} autoPlay muted playsInline style={{position: 'absolute', top: '15px', right: '15px', width: '100px', height: '130px', objectFit: 'cover', border: '2px solid #fff', borderRadius: '6px', backgroundColor: '#222'}} />
            </div>
          ) : (
            <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#fff', gap: '10px'}}>
              <div style={{fontSize: '36px'}}>🗣️</div>
              <div style={{fontWeight: 'bold'}}>Audio Call Connected</div>
              <div style={{fontSize: '12px', color: '#8696a0'}}>Secure encrypted peer link</div>
              <audio ref={remoteVideoRef} autoPlay />
              <audio ref={localVideoRef} autoPlay muted />
            </div>
          )}
          <button onClick={() => terminateCallSession(true)} style={{position: 'absolute', bottom: '15px', left: '50%', transform: 'translateX(-50%)', backgroundColor: '#ea4335', border: 'none', borderRadius: '50%', width: '45px', height: '45px', color: '#fff', fontSize: '18px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center'}} title="Disconnect Call">❌</button>
        </div>
      )}

      {/* INITIAL NAME MODAL */}
      {showNameModal && (
        <div style={styles.modalOverlay}>
          <div style={{...styles.modalContent, backgroundColor: '#fff', width: '300px', padding: '20px'}} className="animated-modal">
            <h3 style={{margin: '0 0 10px 0'}}>What's your name? 👤</h3>
            <form onSubmit={handleSaveName} style={{display: 'flex', flexDirection: 'column', gap: '10px'}}>
              <input type="text" value={nameInput} onChange={(e) => setNameInput(e.target.value)} placeholder="Enter your name..." style={styles.modalInput} maxLength={20} required />
              <button type="submit" style={styles.modalBtn}>Save & Continue</button>
            </form>
          </div>
        </div>
      )}

      {/* COMPREHENSIVE PROFILE MODAL */}
      {showProfileModal && (
        <div style={styles.modalOverlay}>
          <div style={{...styles.modalContent, backgroundColor: darkMode ? '#222e35' : '#fff', width: '340px', padding: '24px'}} className="animated-modal">
            <h3 style={{color: currentStyles.textColor, marginTop: 0, textAlign: 'center'}}>Profile Settings ⚙️</h3>
            <form onSubmit={handleUpdateProfile} style={{display: 'flex', flexDirection: 'column', gap: '12px'}}>
              <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center'}}>
                <input type="file" accept="image/*" ref={profilePicInputRef} onChange={handleProfilePicChange} style={{display: 'none'}} />
                <div onClick={() => profilePicInputRef.current.click()} style={{width: '80px', height: '80px', borderRadius: '50%', cursor: 'pointer', overflow: 'hidden', display: 'flex', justifyContent: 'center', alignItems: 'center', backgroundColor: getAvatarColor(myDisplayName)}}>
                  {avatarPreview ? <img src={avatarPreview} alt="Preview" style={{width: '100%', height: '100%', objectFit: 'cover'}} /> : <span style={{fontSize: '28px', color: '#fff'}}>{myDisplayName ? myDisplayName[0].toUpperCase() : '?'}</span>}
                </div>
                <span style={{fontSize: '11px', color: '#00a884', marginTop: '4px', cursor: 'pointer'} } onClick={() => profilePicInputRef.current.click()}>Change Photo 📸</span>
              </div>
              <div>
                <label style={{color: '#667781', fontSize: '11px', display: 'block', marginBottom: '3px'}}>Your Name</label>
                <input type="text" value={nameInput} onChange={(e) => setNameInput(e.target.value)} style={{...styles.modalInput, width: '92%', backgroundColor: currentStyles.inputBg, color: currentStyles.textColor, border: `1px solid ${currentStyles.borderColor}`}} maxLength={20} required />
              </div>
              <div>
                <label style={{color: '#667781', fontSize: '11px', display: 'block', marginBottom: '3px'}}>Status</label>
                <input type="text" value={statusInput} onChange={(e) => setStatusInput(e.target.value)} style={{...styles.modalInput, width: '92%', backgroundColor: currentStyles.inputBg, color: currentStyles.textColor, border: `1px solid ${currentStyles.borderColor}`}} maxLength={40} />
              </div>
              <div>
                <label style={{color: '#667781', fontSize: '11px', display: 'block', marginBottom: '6px'}}>Chat Wallpaper theme 🎨</label>
                <div style={{display: 'flex', gap: '10px', alignItems: 'center'}}>
                  {WALLPAPERS.map((wp) => (
                    <div key={wp.id} onClick={() => setMyWallpaper(wp.id)} style={{width: '30px', height: '30px', borderRadius: '50%', backgroundColor: wp.value, cursor: 'pointer', border: myWallpaper === wp.id ? '2px solid #00a884' : '1px solid #ccc', boxSizing: 'border-box'}} title={wp.name} />
                  ))}
                </div>
              </div>
              <div style={{display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '8px'}}>
                <button type="button" onClick={() => { setShowProfileModal(false); setAvatarPreview(myProfilePic); }} style={{...styles.modalBtn, backgroundColor: '#ea4335'}}>Cancel</button>
                <button type="submit" style={styles.modalBtn}>Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREATE WORKSPACE GROUP MODAL */}
      {showCreateGroupModal && (
        <div style={styles.modalOverlay}>
          <div style={{...styles.modalContent, backgroundColor: darkMode ? '#222e35' : '#fff', width: '320px', padding: '24px'}} className="animated-modal">
            <h3 style={{color: currentStyles.textColor, marginTop: 0}}>Create Workspace Group 👥</h3>
            <form onSubmit={handleCreateGroupSubmit} style={{display: 'flex', flexDirection: 'column', gap: '14px'}}>
              <input type="text" value={newGroupName} onChange={(e) => setNewGroupName(e.target.value)} placeholder="Enter group title..." style={{...styles.modalInput, backgroundColor: currentStyles.inputBg, color: currentStyles.textColor, border: `1px solid ${currentStyles.borderColor}`}} required />
              
              <div style={{maxHeight: '150px', overflowY: 'auto', textAlign: 'left'}}>
                <label style={{color: '#667781', fontSize: '12px', display: 'block', marginBottom: '6px'}}>Select Subscribers:</label>
                {users.map(u => (
                  <div key={u.uid} style={{display: 'flex', alignItems: 'center', gap: '8px', padding: '4px 0', color: currentStyles.textColor}}>
                    <input type="checkbox" checked={!!selectedMembers[u.uid]} onChange={() => setSelectedMembers(prev => ({ ...prev, [u.uid]: !prev[u.uid] }))} id={`member-${u.uid}`} />
                    <label htmlFor={`member-${u.uid}`} style={{fontSize: '14px', cursor:'pointer'}}>{u.name}</label>
                  </div>
                ))}
              </div>

              <div style={{display:'flex', gap:'8px', justifyContent:'flex-end'}}>
                <button type="button" onClick={() => setShowCreateGroupModal(false)} style={{...styles.modalBtn, backgroundColor: '#ea4335'}}>Cancel</button>
                <button type="submit" style={styles.modalBtn}>Build Room</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MAIN LAYOUT STRUCTURE */}
      <div
  style={{
    ...styles.sidebar,
    width: isMobile ? "100%" : "30%",
    display: activeChat && isMobile ? "none" : "flex",
    borderRight: `1px solid ${currentStyles.borderColor}`,
    flexDirection: "column"
  }}
>
        <div style={{...styles.sidebarHeader, backgroundColor: currentStyles.headerBg, color: currentStyles.textColor}}>
          <div style={{display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer'}} onClick={() => setShowProfileModal(true)}>
            <div style={{width: '40px', height: '40px', borderRadius: '50%', backgroundColor: '#00a884', display: 'flex', justifyContent: 'center', alignItems: 'center', overflow:'hidden'}}>
              {myProfilePic ? <img src={myProfilePic} alt="Me" style={{width:'100%', height:'100%', objectFit:'cover'}}/> : <span style={{color: '#fff', fontWeight: 'bold'}}>{myDisplayName ? myDisplayName[0].toUpperCase() : 'U'}</span>}
            </div>
            <div>
              <div style={{fontWeight: 'bold', fontSize: '14px'}}>{myDisplayName || "Loading..."}</div>
              <div style={{fontSize: '11px', color: '#667781'}}>{myStatus}</div>
            </div>
          </div>
          <div style={{display: 'flex', gap: '12px', alignItems: 'center'}}>
            <button onClick={() => setDarkMode(!darkMode)} style={{background: 'none', border: 'none', cursor: 'pointer', fontSize: '18px'}} title="Toggle Dark Theme">{darkMode ? '☀️' : '🌙'}</button>
            <button onClick={() => setShowCreateGroupModal(true)} style={{background: 'none', border: 'none', cursor: 'pointer', fontSize: '18px'}} title="Create Group">👥</button>
            <button onClick={handleLogout} style={{background: 'none', border: 'none', cursor: 'pointer', fontSize: '18px'}} title="Logout">Logout</button>
          </div>
        </div>

        {/* CHAT CHANNELS LIST */}
        <div style={{flex: 1, overflowY: 'auto'}}>
          {/* Group Rooms */}
          {groups.map(group => {
            const roomId = group.id;
            const count = unreadCounts[roomId] || 0;
            const isSelected = activeChat?.isGroup && activeChat?.id === group.id;
            return (
              <div key={group.id} onClick={() => setActiveChat(group)} style={{...styles.chatListItem, borderBottom: `1px solid ${currentStyles.borderColor}`, backgroundColor: isSelected ? (darkMode ? '#2a3942' : '#ebebeb') : 'transparent', color: currentStyles.textColor}}>
                <div style={{width: '45px', height: '45px', borderRadius: '50%', backgroundColor: '#075e54', display: 'flex', justifyContent: 'center', alignItems: 'center', color: '#fff', fontWeight: 'bold'}}>G</div>
                <div style={{flex: 1, marginLeft: '12px'}}>
                  <div style={{fontWeight: '500'}}>{group.groupName}</div>
                  <div style={{fontSize: '12px', color: '#667781'}}>Workspace Room</div>
                </div>
                {count > 0 && <span style={styles.badge}>{count}</span>}
              </div>
            );
          })}

          {/* Private DMs */}
          {users.map(u => {
            const roomId = getChatRoomId(currentUser.uid, u.uid);
            const count = unreadCounts[roomId] || 0;
            const isSelected = !activeChat?.isGroup && activeChat?.uid === u.uid;
            return (
              <div key={u.uid} onClick={() => setActiveChat(u)} style={{...styles.chatListItem, borderBottom: `1px solid ${currentStyles.borderColor}`, backgroundColor: isSelected ? (darkMode ? '#2a3942' : '#ebebeb') : 'transparent', color: currentStyles.textColor}}>
                <div style={{width: '45px', height: '45px', borderRadius: '50%', backgroundColor: getAvatarColor(u.name), display: 'flex', justifyContent: 'center', alignItems: 'center', color: '#fff', fontWeight: 'bold', overflow: 'hidden'}}>
                  {u.profilePic ? <img src={u.profilePic} alt="" style={{width:'100%', height:'100%', objectFit:'cover'}} /> : u.name[0].toUpperCase()}
                </div>
                <div style={{flex: 1, marginLeft: '12px'}}>
                  <div style={{fontWeight: '500'}}>{u.name}</div>
                  <div style={{fontSize: '12px', color: '#667781', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap'}}>{u.status}</div>
                </div>
                {count > 0 && <span style={styles.badge}>{count}</span>}
              </div>
            );
          })}
        </div>
      </div>

      {/* CHAT WINDOW SECTION */}
      <div
  style={{
    flex: 1,
    display: (!activeChat && isMobile) ? "none" : "flex",
    flexDirection: "column",
    background: activeWallpaperBackground,
    width: "100%"
  }}
>
        {activeChat ? (
          <>
            {/* CHAT BOX HEADER */}
            <div style={{...styles.chatHeader, backgroundColor: currentStyles.headerBg, borderBottom: `1px solid ${currentStyles.borderColor}`, color: currentStyles.textColor}}>
              <div style={{display:'flex', alignItems:'center', gap:'12px'}}>
              {isMobile && (
  <button
    onClick={() => setActiveChat(null)}
    style={{
      background: "none",
      border: "none",
      fontSize: "22px",
      cursor: "pointer",
      color: currentStyles.textColor
    }}
  >
    ←
  </button>
)}
                <div style={{width: '40px', height: '40px', borderRadius: '50%', backgroundColor: activeChat.isGroup ? '#075e54' : getAvatarColor(activeChat.name), display: 'flex', justifyContent: 'center', alignItems: 'center', color: '#fff', fontWeight: 'bold', overflow: 'hidden'}}>
                  {activeChat.isGroup ? 'G' : (activeChat.profilePic ? <img src={activeChat.profilePic} alt="" style={{width:'100%', height:'100%', objectFit:'cover'}} /> : activeChat.name[0].toUpperCase())}
                </div>
                <div>
                  <div style={{fontWeight: 'bold'}}>{activeChat.isGroup ? activeChat.groupName : activeChat.name}</div>
                  {typingUsers.length > 0 ? (
                    <div style={{fontSize: '12px', color: '#00a884', display:'flex', alignItems:'center', gap:'4px'}}>
                      {typingUsers.join(', ')} typing
                      <div className="typing-bubble"><span className="typing-dot"></span><span className="typing-dot"></span><span className="typing-dot"></span></div>
                    </div>
                  ) : (
                    <div style={{fontSize: '12px', color: '#667781'}}>{activeChat.isGroup ? "Group Active" : activeChat.status}</div>
                  )}
                </div>
              </div>

              {/* INTEGRATED WEBRTC CALL TRIGGER BUTTONS */}
              {!activeChat.isGroup && (
                <div style={{display: 'flex', gap: '18px', paddingRight: '10px'}}>
                  <button onClick={() => initiateCallSession('audio')} style={styles.callActionButton} title="Start Secure Voice Line">
                    📞
                  </button>
                  <button onClick={() => initiateCallSession('video')} style={styles.callActionButton} title="Start Secure Video Stream">
                    📹
                  </button>
                </div>
              )}
            </div>

            {/* MESSAGES CONSOLE SCROLL */}
            <div style={{flex: 1, overflowY: 'auto', padding: isMobile ? '10px' : '20px 40px', display: 'flex', flexDirection: 'column', gap: '8px'}}>
              {messages.map((msg) => {
                const isMe = msg.senderUid === currentUser.uid;
                const isSelected = selectedMsgId === msg.id;
                return (
                  <div key={msg.id} style={{alignSelf: isMe ? 'flex-end' : 'flex-start', maxWidth: isMobile ? '85%' : '60%', position: 'relative'}}>
                    <div onClick={() => setSelectedMsgId(isSelected ? null : msg.id)} style={{
                      backgroundColor: isMe ? (darkMode ? '#005c4b' : '#d9fdd3') : (darkMode ? '#202c33' : '#fff'),
                      color: currentStyles.textColor,
                      padding: '8px 12px',
                      borderRadius: '8px',
                      boxShadow: '0 1px 1px rgba(0,0,0,0.1)',
                      cursor: 'pointer'
                    }}>
                      {!isMe && activeChat.isGroup && (
                        <div style={{fontSize: '11px', fontWeight: 'bold', color: '#53bdeb', marginBottom: '2px'}}>{msg.senderName}</div>
                      )}
                      
                      {msg.isPhoto ? (
                        <img src={msg.text} alt="Shared Payload" style={{maxWidth: '100%', borderRadius: '6px', maxHeight: '240px', objectFit: 'cover'}} />
                      ) : (
                        <div style={{fontSize: '14.2px', wordBreak: 'break-word'}}>{renderMessageContent(msg.text, msg.isDeletedEveryone)}</div>
                      )}

                      <div style={{display: 'flex', justifyContent: 'flex-end', alignItems: 'center', fontSize: '10px', color: '#8696a0', marginTop: '4px', textAlign: 'right'}}>
                        {new Date(msg.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                        {isMe && renderCheckmarks(msg)}
                      </div>
                    </div>

                    {/* CONTEXTUAL ACTION FLOATING DROPDOWN */}
                    {isSelected && (
                      <div style={{...styles.dropdownPanel, right: isMe ? 0 : 'auto', left: !isMe ? 0 : 'auto', backgroundColor: darkMode ? '#233138' : '#fff', border: `1px solid ${currentStyles.borderColor}`}}>
                        <button onClick={() => deleteForMe(msg.id)} style={{...styles.dropdownItem, color: currentStyles.textColor}}>Delete for me</button>
                        {isMe && !msg.isDeletedEveryone && (
                          <button onClick={() => deleteForEveryone(msg.id)} style={{...styles.dropdownItem, color: '#ea4335'}}>Delete for everyone</button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>

            {/* FLOATING EMOJI ENGINE DRAWER */}
            {showEmojiPicker && (
              <div ref={emojiPickerRef} style={{...styles.emojiDrawer, backgroundColor: darkMode ? '#222e35' : '#f0f2f5', border: `1px solid ${currentStyles.borderColor}`}}>
                <div style={{display: 'flex', flexDirection: 'column', gap: '12px', height: '100%'}}>
                  {EMOJI_CATEGORIES.map((cat, i) => (
                    <div key={i}>
                      <div style={{fontSize: '12px', fontWeight: 'bold', color: '#667781', paddingBottom: '6px', textAlign: 'left'}}>{cat.title}</div>
                      <div className="emoji-scroll-zone" style={{display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', gap: '6px', maxHeight: '75px', overflowY: 'auto'}}>
                        {cat.list.map((emo, idx) => (
                          <button key={idx} className="emoji-grid-btn" onClick={() => handleEmojiClick(emo)}>{emo}</button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* CHAT COMPOSER BOTTOM INPUT BAR */}
            <div style={{...styles.inputArea, backgroundColor: currentStyles.headerBg, borderTop: `1px solid ${currentStyles.borderColor}`}}>
              <button onClick={() => setShowEmojiPicker(!showEmojiPicker)} style={{background: 'none', border: 'none', cursor: 'pointer', fontSize: '20px', display: 'flex', alignItems: 'center'}} title="Emojis">😀</button>
              
              <input type="file" accept="image/*" ref={fileInputRef} onChange={handleDirectPhotoUpload} style={{display: 'none'}} />
              <button className="premium-gallery-trigger" onClick={() => fileInputRef.current.click()} title="Send Document Media">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path className="premium-gallery-icon" d="M9 22H15C20 22 22 20 22 15V9C22 4 20 2 15 2H9C4 2 2 4 2 9V15C2 20 4 22 9 22Z" stroke={darkMode ? "#8696a0" : "#54656f"} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                  <path className="premium-gallery-icon" d="M9 10C9.82843 10 10.5 9.32843 10.5 8.5C10.5 7.67157 9.82843 7 9 7C8.17157 7 7.5 7.67157 7.5 8.5C7.5 9.32843 8.17157 10 9 10Z" stroke={darkMode ? "#8696a0" : "#54656f"} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                  <path className="premium-gallery-icon" d="M2.67004 18.9501L7.60004 15.6401C8.39004 15.1101 9.53004 15.1701 10.24 15.7801L10.57 16.0701C11.35 16.7401 12.61 16.7401 13.39 16.0701L17.55 12.5001C18.33 11.8301 19.59 11.8301 20.37 12.5001L22 13.9001" stroke={darkMode ? "#8696a0" : "#54656f"} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </button>

              <form onSubmit={(e) => handleSendMessage(e, null, false)} style={{flex: 1, display: 'flex', gap: '10px', alignItems: 'center'}}>
                <input type="text" value={newMessage} onChange={handleInputChange} placeholder="Type a message..." style={{...styles.chatInput, backgroundColor: currentStyles.inputBg, color: currentStyles.textColor}} />
                <button type="submit" style={{background: 'none', border: 'none', cursor: 'pointer', fontSize: '20px', display: 'flex', alignItems: 'center', padding: '4px'}} title="Send message">🕊️</button>
              </form>
            </div>
          </>
        ) : (
          <div style={{...styles.welcomeContainer, color: currentStyles.textColor}}>
            <h2 style={{fontWeight: '300', margin: '0 0 8px 0'}}>QuickChat Pro Terminal v2.1</h2>
            <p style={{color: '#667781', fontSize: '14px', margin: 0}}>Select any workspace stream or direct secure line to transmit encrypted packages.</p>
          </div>
        )}
      </div>
    </div>
  );
};

// FULL DESIGN SYSTEM OBJECT MAPPINGS
const styles = {
  whatsappContainer: { display: 'flex', width: '100vw', height: '100vh', overflow: 'hidden', fontFamily: 'Segoe UI, Helvetica Neue, Arial, sans-serif' },
  sidebar: { display: 'flex', flexDirection: 'column' },
  sidebarHeader: { height: '60px', padding: '0 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
  chatListItem: { display: 'flex', padding: '12px 16px', alignItems: 'center', cursor: 'pointer', transition: 'background-color 0.2s' },
  badge: { backgroundColor: '#25d366', color: '#fff', fontSize: '12px', minWidth: '18px', height: '18px', borderRadius: '50%', display: 'flex', justifyContent: 'center', alignItems: 'center', fontWeight: 'bold', padding: '2px' },
  chatHeader: { height: '60px', padding: '0 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', zIndex: 10 },
  inputArea: { padding: '10px 16px', display: 'flex', alignItems: 'center', gap: '15px', position: 'relative', zIndex: 110 },
  chatInput: { flex: 1, border: 'none', padding: '10px 14px', borderRadius: '8px', outline: 'none', fontSize: '14.5px' },
  welcomeContainer: { flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', textAlign: 'center' },
  modalOverlay: { position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.45)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 99999 },
  modalContent: { borderRadius: '12px', boxShadow: '0 8px 24px rgba(0,0,0,0.25)', display:'flex', flexDirection:'column', alignItems:'center' },
  modalInput: { padding: '10px', borderRadius: '6px', outline: 'none', fontSize: '14px' },
  modalBtn: { padding: '8px 16px', backgroundColor: '#00a884', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold', fontSize:'13px' },
  dropdownPanel: { position: 'absolute', top: '40px', width: '150px', borderRadius: '6px', boxShadow: '0 2px 8px rgba(0,0,0,0.15)', padding: '4px 0', zIndex: 50, display: 'flex', flexDirection: 'column' },
  dropdownItem: { background: 'none', border: 'none', textAlign: 'left', padding: '8px 14px', fontSize: '13px', cursor: 'pointer', width: '100%' },
  emojiDrawer: { position: 'absolute', bottom: '62px', left: '16px', width: '360px', padding: '14px 20px', height: '240px', display: 'flex', flexDirection: 'column', boxSizing: 'border-box', borderRadius: '12px', boxShadow: '0 -2px 10px rgba(0,0,0,0.1), 0 4px 12px rgba(0,0,0,0.15)', zIndex: 120 },
  richLinkCard: { display: 'block', padding: '8px', backgroundColor: 'rgba(0,0,0,0.06)', borderRadius: '6px', marginTop: '6px', textDecoration: 'none', borderLeft: '3px solid #00a884' },
  tickStyle: { fontSize: '11px', marginLeft: '4px', letterSpacing: '-1px', fontWeight: 'bold' },
  callActionButton: { background: 'none', border: 'none', fontSize: '20px', cursor: 'pointer', opacity: 0.8, transition: 'transform 0.2s' },
  liveCallViewport: { position: 'fixed', top: '80px', right: '30px', width: '320px', height: '420px', backgroundColor: '#111b21', borderRadius: '16px', boxShadow: '0 12px 36px rgba(0,0,0,0.4)', overflow: 'hidden', zIndex: 5000, border: '1px solid rgba(255,255,255,0.1)' }
};

const lightStyles = { bg: { backgroundColor: '#f0f2f5' }, sidebar: { backgroundColor: '#fff' }, borderColor: '#e9edef', headerBg: { backgroundColor: '#f0f2f5' }, textColor: '#111b21', inputBg: '#fff' };
const darkStyles = { bg: { backgroundColor: '#0b141a' }, sidebar: { backgroundColor: '#111b21' }, borderColor: '#222e35', headerBg: { backgroundColor: '#202c33' }, textColor: '#e9edef', inputBg: '#2a3942' };

export default ChatScreen;
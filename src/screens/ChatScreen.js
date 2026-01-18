import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  Image,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import {
  collection,
  doc,
  addDoc,
  setDoc,
  getDoc,
  query,
  orderBy,
  onSnapshot,
  serverTimestamp,
} from 'firebase/firestore';
import { getUserSession } from '../Components/getUserSession';
import { db } from '../Firebase/FirebaseConfig';
import SendPushNotification from '../Components/SendPushNotification';
import { useTheme } from '../ContextAPI/ThemeProvider';

const ChatScreen = ({ route }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  // Dynamic colors based on theme
  const colors = {
    background: isDark ? '#121212' : '#f8fcff',
    card: isDark ? '#1E1E1E' : '#ffffff',
    text: isDark ? '#ffffff' : '#222222',
    subText: isDark ? '#bbbbbb' : '#777777',
    highlightCard: isDark ? '#1A2A3A' : '#E0F7FF',
    modalBg: isDark ? '#1E1E1E' : '#ffffff',
    inputBg: isDark ? '#2C2C2C' : '#ffffff',
    placeholder: isDark ? '#888888' : 'gray',
    border: isDark ? '#333333' : '#cccccc',
    divider: isDark ? '#333333' : '#eee',
    iconTint: '#1e90ff',
  };

  const {
    chatId: paramChatId = '',
    receiverPhone = '',
    receiverName = '',
    receiverImage = '',
  } = route.params || {};

  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [session, setSession] = useState(null);
  const [isTyping, setIsTyping] = useState(false);
  const [editingMessage, setEditingMessage] = useState(null);
  const [receiverOnline, setReceiverOnline] = useState(false);

  const flatListRef = useRef(null);
  const typingTimeout = useRef(null);

  // Load session
  useEffect(() => {
    const loadSession = async () => {
      const s = await getUserSession();
      setSession(s);
    };
    loadSession();
  }, []);

  // Dynamic online status for receiver
  useEffect(() => {
    if (!receiverPhone) return;
    const userRef = doc(db, 'UsersData', receiverPhone);
    const unsubscribe = onSnapshot(userRef, snap => {
      setReceiverOnline(snap.exists() && snap.data()?.online === true);
    });
    return () => unsubscribe();
  }, [receiverPhone]);

  // Set current user online/offline
  useEffect(() => {
    if (!session) return;
    const userRef = doc(db, 'UsersData', session.phone);
    setDoc(userRef, { online: true }, { merge: true });
    return () => {
      setDoc(userRef, { online: false }, { merge: true });
    };
  }, [session]);

  const chatId =
    paramChatId ||
    (session &&
      receiverPhone &&
      [session.phone, receiverPhone].sort().join('_'));

  // Listen for messages
  useEffect(() => {
    if (!session || !chatId) return;

    const messagesRef = collection(db, 'Chats', chatId, 'messages');
    const q = query(messagesRef, orderBy('timestamp', 'asc'));

    const unsubscribe = onSnapshot(q, snapshot => {
      const msgs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setMessages(msgs);
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);

      snapshot.docs.forEach(async docSnap => {
        const msg = docSnap.data();
        const msgRef = doc(db, 'Chats', chatId, 'messages', docSnap.id);

        if (msg.receiver === session.phone && !msg.seen) {
          await setDoc(msgRef, { seen: true }, { merge: true });
        }
        if (msg.sender === session.phone && !msg.delivered) {
          await setDoc(msgRef, { delivered: true }, { merge: true });
        }
      });
    });

    // Typing indicator listener
    const typingRef = doc(db, 'Chats', chatId, 'typing', receiverPhone);
    const unsubscribeTyping = onSnapshot(typingRef, snap => {
      setIsTyping(snap.exists() && snap.data()?.typing === true);
    });

    return () => {
      unsubscribe();
      unsubscribeTyping();
    };
  }, [session, chatId]);

  const updateTyping = async typing => {
    if (!session || !chatId) return;
    const typingRef = doc(db, 'Chats', chatId, 'typing', session.phone);
    await setDoc(typingRef, { typing }, { merge: true });
  };

  const handleInputChange = text => {
    setInput(text);
    updateTyping(true);

    if (typingTimeout.current) clearTimeout(typingTimeout.current);
    typingTimeout.current = setTimeout(() => {
      updateTyping(false);
    }, 1500);
  };

  const handleSend = async () => {
    if (!input.trim() || !session || !chatId) return;
    setInput('');
    const userDocRef = doc(db, 'UsersData', session.phone);
    const userSnap = await getDoc(userDocRef);
    const userData = userSnap.data();

    try {
      const messagesRef = collection(db, 'Chats', chatId, 'messages');

      if (editingMessage) {
        const editRef = doc(db, 'Chats', chatId, 'messages', editingMessage.id);
        await setDoc(editRef, { text: input, edited: true }, { merge: true });
        setEditingMessage(null);
      } else {
        const message = {
          sender: userData.Phone,
          senderName: userData.Name,
          senderAvatar: userData.Image,
          receiver: receiverPhone,
          text: input,
          timestamp: serverTimestamp(),
          seen: false,
          delivered: false,
          deleted: false,
          edited: false,
        };
        console.log('Sending message:', message);
        await addDoc(messagesRef, message);
      }

      const chatRef = doc(db, 'Chats', chatId);
      await setDoc(
        chatRef,
        {
          users: [session.phone, receiverPhone],
          lastMessage: input,
          lastSenderName: userData.Name,
          lastTimestamp: serverTimestamp(),
          userDetails: {
            [session.phone]: { name: userData.Name, avatar: userData.Image },
            [receiverPhone]: { name: receiverName, avatar: receiverImage },
          },
        },
        { merge: true },
      );

      updateTyping(false);
      SendPushNotification(
        receiverPhone,
        'Tailor Stitching App 👔',
        `You have a new message!`,
        {
          type: 'message',
          senderPhone: session.phone, // sender's phone
          senderName: userData.Name, // sender's name
        },
      );
    } catch (err) {
      console.error('Failed to send message:', err);
    }
  };

  const handleLongPress = item => {
    if (item.deleted) return;

    Alert.alert(
      'Options',
      'Are you sure you want to Delete/Edit message?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Edit',
          onPress: () => {
            if (!item.deleted) {
              setInput(item.text);
              setEditingMessage(item);
            }
          },
        },
        {
          text: 'Delete',
          onPress: async () => {
            const msgRef = doc(db, 'Chats', chatId, 'messages', item.id);
            await setDoc(
              msgRef,
              { text: 'This message was deleted', deleted: true },
              { merge: true },
            );
          },
        },
      ],
      { cancelable: true },
    );
  };

  const renderItem = ({ item, index }) => {
    const isMe = item.sender === session?.phone;

    let time = '';
    if (item.timestamp?.seconds) {
      const date = new Date(item.timestamp.seconds * 1000);
      let hours = date.getHours();
      const minutes = date.getMinutes().toString().padStart(2, '0');
      const ampm = hours >= 12 ? 'PM' : 'AM';
      hours = hours % 12 || 12;
      time = `${hours}:${minutes} ${ampm}`;
    }

    let tick = '✓';
    let tickColor = isMe ? '#fff' : colors.subText;
    if (item.seen) {
      tick = '✓✓';
      tickColor = isMe ? '#fff' : '#00ccffff';
    } else if (item.delivered) {
      tick = '✓✓';
      tickColor = isMe ? '#fff' : colors.subText;
    }

    const messageTextStyle = item.deleted
      ? { fontStyle: 'italic', color: isMe ? '#eee' : colors.subText }
      : {
          fontSize: 14,
          color: isMe ? '#fff' : colors.text, // White for sent, dynamic for received
        };

    const timeTextStyle = {
      fontSize: 10,
      color: isMe ? '#eee' : colors.subText, // White for sent, dynamic for received
    };

    return (
      <TouchableOpacity onLongPress={() => handleLongPress(item)}>
        <View
          style={[
            styles.messageContainer,
            isMe ? styles.myMessage : styles.theirMessage,
          ]}
        >
          {!isMe && !item.deleted && (
            <Image source={{ uri: receiverImage }} style={styles.avatar} />
          )}
          <View
            style={[
              styles.textBubble,
              {
                backgroundColor: isMe ? '#007bff' : colors.card,
                borderTopRightRadius: isMe ? 0 : 15,
                borderTopLeftRadius: !isMe ? 0 : 15,
              },
            ]}
          >
            <Text style={messageTextStyle}>{item.text}</Text>
            <View style={styles.timeRow}>
              {item.edited && !item.deleted && (
                <Text
                  style={[
                    styles.editedLabel,
                    { color: isMe ? '#eee' : colors.subText },
                  ]}
                >
                  Edited{' '}
                </Text>
              )}
              <Text style={timeTextStyle}>{time} </Text>
              {isMe && !item.deleted && (
                <Text style={[styles.tick, { color: tickColor }]}>{tick}</Text>
              )}
            </View>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  if (!receiverPhone)
    return (
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          backgroundColor: colors.background,
        }}
      >
        <Text style={{ color: colors.text }}>No chat selected</Text>
      </View>
    );

  const handleCallPress = () => {
    Alert.alert('Call', 'Call functionality is not available right now.');
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}
    >
      <View
        style={[
          styles.header,
          { backgroundColor: colors.card, borderBottomColor: colors.border },
        ]}
      >
        <View style={{ position: 'relative' }}>
          <Image
            source={{ uri: receiverImage }}
            style={[styles.headerAvatar, { borderColor: colors.border }]}
          />
          {receiverOnline ? (
            <View style={[styles.onlineDot, { borderColor: colors.card }]} />
          ) : (
            <View
              style={[
                styles.onlineDot,
                { backgroundColor: 'gray', borderColor: colors.card },
              ]}
            />
          )}
        </View>
        <View style={styles.headerInfo}>
          <Text style={[styles.headerName, { color: colors.text }]}>
            {receiverName}
          </Text>
          {isTyping && (
            <Text style={{ fontSize: 12, color: colors.subText }}>
              Typing...
            </Text>
          )}
          {!isTyping && (
            <Text style={[styles.headerPhone, { color: colors.subText }]}>
              {receiverPhone}
            </Text>
          )}
        </View>
        <TouchableOpacity onPress={handleCallPress} style={{ padding: 8 }}>
          <Text style={{ fontSize: 18, color: colors.text }}>📞</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        ref={flatListRef}
        data={messages}
        keyExtractor={item => item.id}
        renderItem={renderItem}
        contentContainerStyle={{ paddingVertical: 5 }}
        onContentSizeChange={() =>
          flatListRef.current?.scrollToEnd({ animated: true })
        }
        onLayout={() => flatListRef.current?.scrollToEnd({ animated: true })}
      />

      <View
        style={[
          styles.inputContainer,
          {
            backgroundColor: colors.card,
            borderTopColor: colors.border,
          },
        ]}
      >
        <View
          style={[
            styles.inputWrapper,
            {
              backgroundColor: colors.inputBg,
              borderColor: colors.border,
            },
          ]}
        >
          <TextInput
            style={[styles.input, { color: colors.text }]}
            placeholder="Type a message..."
            placeholderTextColor={colors.placeholder}
            value={input}
            onChangeText={handleInputChange}
          />
          <TouchableOpacity style={styles.cameraButton}>
            <Image
              source={require('../Resource/camera.png')}
              style={[styles.cameraIcon, { tintColor: colors.placeholder }]}
            />
          </TouchableOpacity>
        </View>
        <TouchableOpacity onPress={handleSend} style={styles.sendButton}>
          <Image
            source={require('../Resource/send.png')}
            style={styles.sendIcon}
          />
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
};

export default ChatScreen;

const styles = StyleSheet.create({
  container: { flex: 1 }, // Background color set dynamically
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderBottomWidth: 0.5,
  },
  headerAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    marginRight: 10,
    borderWidth: 1,
  },
  onlineDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: 'green',
    position: 'absolute',
    top: 35,
    right: 10,
    borderWidth: 1,
  },
  headerInfo: { flex: 1 },
  headerName: { fontSize: 16, fontWeight: 'bold' },
  headerPhone: { fontSize: 12 },

  messageContainer: {
    flexDirection: 'row',
    marginHorizontal: 10,
    marginVertical: 4,
    alignItems: 'flex-end',
  },
  myMessage: { justifyContent: 'flex-end', alignSelf: 'flex-end' },
  theirMessage: { justifyContent: 'flex-start', alignSelf: 'flex-start' },
  avatar: { width: 30, height: 30, borderRadius: 15, marginRight: 6 },

  textBubble: {
    padding: 8,
    borderRadius: 15,
    maxWidth: '80%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 1,
    elevation: 1,
  },
  // Removed myBubble/theirBubble static styles in favor of dynamic inline styles

  editedLabel: { fontSize: 10, marginTop: 2 },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    marginTop: 4,
  },
  tick: { fontSize: 12, marginLeft: 4 },
  inputContainer: {
    flexDirection: 'row',
    padding: 8,
    borderTopWidth: 0.5,
    alignItems: 'center',
  },
  inputWrapper: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 0.5,
    borderRadius: 25,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'ios' ? 8 : 6,
    marginRight: 6,
  },
  input: {
    flex: 1,
    fontSize: 15,
  },
  cameraButton: {
    marginLeft: 8,
    padding: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cameraIcon: {
    width: 22,
    height: 22,
  },
  sendButton: {
    backgroundColor: '#007AFF',
    borderRadius: 25,
    padding: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendIcon: {
    width: 20,
    height: 20,
    tintColor: '#fff',
  },
});
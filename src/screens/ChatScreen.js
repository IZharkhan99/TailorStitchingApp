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
  getMessages, 
  sendMessage, 
  subscribeToMessages, 
  subscribeToTyping, 
  updateTypingStatus,
  getProfile
} from '../Services/dataService';
import { useLanguage } from '../ContextAPI/LanguageProvider';
import SendPushNotification from '../Components/SendPushNotification';
import { useTheme } from '../ContextAPI/ThemeProvider';

const ChatScreen = ({ route }) => {
  const { theme, colors, isDark } = useTheme();
  const { t } = useLanguage();

  // Unified Color Palette removed as it is now in useTheme() hook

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

  useEffect(() => {
    getUserSession().then(setSession);
  }, []);

  // Session handled in AuthContext, but we can still fetch if needed
  useEffect(() => {
    getUserSession().then(setSession);
  }, []);

  const chatId = paramChatId || (session && receiverPhone && [session.phone, receiverPhone].sort().join('_'));

  useEffect(() => {
    if (!session || !chatId) return;

    // 1. Initial Fetch
    const fetchMsgs = async () => {
        const { data } = await getMessages(chatId, true);
        setMessages(data || []);
    };
    fetchMsgs();

    // 2. Subscribe to new messages
    const messageSub = subscribeToMessages(chatId, (newMsg) => {
        setMessages(prev => [...prev, newMsg]);
    });

    // 3. Subscribe to typing status
    const typingSub = subscribeToTyping(chatId, (status) => {
        if (status.user_phone === receiverPhone) {
            setIsTyping(status.typing);
        }
    });

    return () => {
      messageSub.unsubscribe();
      typingSub.unsubscribe();
    };
  }, [session, chatId, receiverPhone]);

  const updateTyping = async typing => {
    if (!session || !chatId) return;
    await updateTypingStatus(chatId, session.phone, typing);
  };

  const handleInputChange = text => {
    setInput(text);
    updateTyping(true);
    if (typingTimeout.current) clearTimeout(typingTimeout.current);
    typingTimeout.current = setTimeout(() => updateTyping(false), 1500);
  };

  const handleSend = async () => {
    if (!input.trim() || !session || !chatId) return;
    const textToSend = input;
    setInput('');
    updateTyping(false);

    try {
      const userData = await getProfile(session.phone);
      
      const senderPhone = session.phone;
      const senderName = userData?.name || session.name || t('User');

      await sendMessage(chatId, {
        sender: senderPhone,
        senderName: senderName,
        receiver: receiverPhone,
        text: textToSend
      });

      SendPushNotification(
        receiverPhone,
        t('Tailor Stitching App 👔'),
        t('You have a new message!'),
        { type: 'message', senderPhone: session.phone, senderName: senderName }
      );
    } catch (err) {
      console.error('Failed to send message:', err);
      Alert.alert(t('Error'), t('Failed to send message.'));
    }
  };

  const handleLongPress = item => {
    // Editing and Deleting to be implemented in dataService later
    return;
  };

  const renderItem = ({ item }) => {
    const isMe = item.sender === session?.phone;

    let time = '';
    if (item.timestamp) {
      const date = new Date(item.timestamp);
      let hours = date.getHours();
      const minutes = date.getMinutes().toString().padStart(2, '0');
      const ampm = hours >= 12 ? 'PM' : 'AM';
      hours = hours % 12 || 12;
      time = `${hours}:${minutes} ${ampm}`;
    }

    let tick = '✓';
    let tickColor = '#fff';
    if (item.seen) {
      tick = '✓✓';
      tickColor = '#87CEEB'; // Light blue for seen
    } else if (item.delivered) {
      tick = '✓✓';
    }

    return (
      <TouchableOpacity onLongPress={() => handleLongPress(item)} activeOpacity={0.8}>
        <View style={[styles.messageContainer, isMe ? styles.myMessage : styles.theirMessage]}>
          {!isMe && !item.deleted && <Image source={{ uri: receiverImage }} style={styles.avatar} />}
          <View style={[styles.textBubble, {
            backgroundColor: isMe ? '#007bff' : colors.card,
            borderTopRightRadius: isMe ? 0 : 15,
            borderTopLeftRadius: !isMe ? 0 : 15,
          }]}>
            <Text style={item.deleted ? { fontStyle: 'italic', color: isMe ? '#eee' : colors.subText } : { fontSize: 14, color: isMe ? '#fff' : colors.text }}>
              {item.text}
            </Text>
            <View style={styles.timeRow}>
              {item.edited && !item.deleted && <Text style={[styles.editedLabel, { color: isMe ? '#eee' : colors.subText }]}>{t('Edited')} </Text>}
              <Text style={{ fontSize: 10, color: isMe ? '#eee' : colors.subText }}>{time} </Text>
              {isMe && !item.deleted && <Text style={[styles.tick, { color: tickColor }]}>{tick}</Text>}
            </View>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  if (!receiverPhone) return (
    <View style={[styles.centerContainer, { backgroundColor: colors.background }]}>
      <Text style={{ color: colors.text }}>{t('No chat selected')}</Text>
    </View>
  );

  return (
    <KeyboardAvoidingView style={[styles.container, { backgroundColor: colors.background }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <View style={[styles.header, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        <View>
          <Image source={{ uri: receiverImage }} style={[styles.headerAvatar, { borderColor: colors.border }]} />
          <View style={[styles.onlineDot, { backgroundColor: receiverOnline ? 'green' : 'gray', borderColor: colors.card }]} />
        </View>
        <View style={styles.headerInfo}>
          <Text style={[styles.headerName, { color: colors.text }]}>{receiverName}</Text>
          <Text style={{ fontSize: 12, color: colors.subText }}>{isTyping ? t('Typing...') : receiverPhone}</Text>
        </View>
        <TouchableOpacity onPress={() => Alert.alert('Call', 'Call functionality is not available right now.')} style={{ padding: 8 }}>
          <Text style={{ fontSize: 18, color: colors.text }}>📞</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        ref={flatListRef}
        data={messages}
        keyExtractor={item => item.id}
        renderItem={renderItem}
        contentContainerStyle={{ paddingVertical: 5 }}
        onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
        onLayout={() => flatListRef.current?.scrollToEnd({ animated: true })}
      />

      <View style={[styles.inputContainer, { backgroundColor: colors.card, borderTopColor: colors.border }]}>
        <View style={[styles.inputWrapper, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
          <TextInput
            style={[styles.input, { color: colors.text }]}
            placeholder={t("Type a message...")}
            placeholderTextColor={colors.placeholder}
            value={input}
            onChangeText={handleInputChange}
          />
        </View>
        <TouchableOpacity onPress={handleSend} style={styles.sendButton}>
          <Image source={require('../Resource/send.png')} style={styles.sendIcon} />
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
};

export default ChatScreen;

const styles = StyleSheet.create({
  container: { flex: 1 },
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', padding: 12, borderBottomWidth: 0.5 },
  headerAvatar: { width: 50, height: 50, borderRadius: 25, marginRight: 10, borderWidth: 1 },
  onlineDot: { width: 12, height: 12, borderRadius: 6, position: 'absolute', top: 35, right: 10, borderWidth: 1 },
  headerInfo: { flex: 1 },
  headerName: { fontSize: 16, fontWeight: 'bold' },
  messageContainer: { flexDirection: 'row', marginHorizontal: 10, marginVertical: 4, alignItems: 'flex-end' },
  myMessage: { justifyContent: 'flex-end', alignSelf: 'flex-end' },
  theirMessage: { justifyContent: 'flex-start', alignSelf: 'flex-start' },
  avatar: { width: 30, height: 30, borderRadius: 15, marginRight: 6 },
  textBubble: { padding: 8, borderRadius: 15, maxWidth: '80%', shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.2, shadowRadius: 1, elevation: 1 },
  editedLabel: { fontSize: 10, marginTop: 2 },
  timeRow: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', marginTop: 4 },
  tick: { fontSize: 12, marginLeft: 4 },
  inputContainer: { flexDirection: 'row', padding: 8, borderTopWidth: 0.5, alignItems: 'center' },
  inputWrapper: { flex: 1, flexDirection: 'row', alignItems: 'center', borderWidth: 0.5, borderRadius: 25, paddingHorizontal: 12, paddingVertical: Platform.OS === 'ios' ? 8 : 6, marginRight: 6 },
  input: { flex: 1, fontSize: 15 },
  sendButton: { backgroundColor: '#007AFF', borderRadius: 25, padding: 12, justifyContent: 'center', alignItems: 'center' },
  sendIcon: { width: 20, height: 20, tintColor: '#fff' },
});
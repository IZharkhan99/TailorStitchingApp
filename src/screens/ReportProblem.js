import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    SafeAreaView,
    TouchableOpacity,
    TextInput,
    KeyboardAvoidingView,
    Platform,
    StatusBar,
    ActivityIndicator,
    Modal,
    FlatList,
    LayoutAnimation,
    UIManager,
    Dimensions,
    RefreshControl
} from 'react-native';
import {
    getFirestore,
    collection,
    addDoc,
    query,
    orderBy,
    doc,
    updateDoc,
    deleteDoc,
    getDocsFromCache,
    getDocsFromServer,
    getDocs
} from '@react-native-firebase/firestore';
import { useTheme } from '../ContextAPI/ThemeProvider';
import { getUserSession } from '../Components/getUserSession';

// Enable LayoutAnimation for Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
}

const { width } = Dimensions.get('window');

export default function ReportProblem({ navigation }) {
    const [description, setDescription] = useState('');
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [reports, setReports] = useState([]);
    const [editingId, setEditingId] = useState(null);
    const [userPhone, setUserPhone] = useState(null);
    const [modalData, setModalData] = useState({ visible: false, title: '', message: '', type: 'info' });
    const [formVisible, setFormVisible] = useState(false);
    const [pendingDeleteId, setPendingDeleteId] = useState(null);

    const { theme } = useTheme();
    const isDark = theme === 'dark';

    // --- THEME & STYLING (Matched to AdminDashboard) ---
    const colors = useMemo(() => ({
        background: isDark ? '#121212' : '#F2F6F9',
        card: isDark ? '#1E1E1E' : '#FFFFFF',
        text: isDark ? '#FFFFFF' : '#1A1A1A',
        subText: isDark ? '#A1A1A1' : '#6E7A8A',
        highlightCard: isDark ? '#252525' : '#E8F4FF',
        modalBg: isDark ? '#1E1E1E' : '#FFFFFF',
        inputBg: isDark ? '#2C2C2C' : '#F9FAFB',
        placeholder: isDark ? '#666666' : '#9CA3AF',
        border: isDark ? '#333333' : '#E5E7EB',
        divider: isDark ? '#333333' : '#F0F0F0',
        primary: '#007AFF', // Professional Blue
        danger: '#FF3B30',
        success: '#34C759',
        warning: '#FF9500',
        shadow: isDark ? '#000000' : '#8898AA',
        fab: '#007AFF',
    }), [isDark]);

    // Fetch User Session and Reports (Cache First Strategy)
    useEffect(() => {
        fetchReports();
    }, []);

    const fetchReports = async (isRefresh = false) => {
        try {
            const session = await getUserSession();
            const phone = session?.phone;

            if (phone) {
                setUserPhone(phone);
            } else {
                if (isRefresh) setRefreshing(false);
                else setLoading(false);
                return;
            }

            if (!isRefresh) setLoading(true);

            const db = getFirestore();
            const colRef = collection(db, 'UsersData', phone, 'Reports');
            const q = query(colRef, orderBy('createdAt', 'desc'));

            let snapshot;
            if (isRefresh) {
                // Force server fetch on pull-to-refresh
                snapshot = await getDocsFromServer(q);
            } else {
                try {
                    // 1. Attempt to read from cache first
                    snapshot = await getDocsFromCache(q);
                    if (snapshot.empty) {
                        throw new Error('Cache empty');
                    }
                } catch (e) {
                    // 2. Fallback to server
                    console.log('Fetching reports from server...');
                    snapshot = await getDocsFromServer(q);
                }
            }

            const fetchedReports = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));

            LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
            setReports(fetchedReports);
        } catch (error) {
            console.error("Error fetching reports:", error);
            // Final fallback
            try {
                const session = await getUserSession();
                const db = getFirestore();
                const q = query(collection(db, 'UsersData', session?.phone, 'Reports'), orderBy('createdAt', 'desc'));
                const snapshot = await getDocs(q);
                const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
                LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                setReports(data);
            } catch (finalErr) {
                console.error('Final fallback failed', finalErr);
            }
        } finally {
            if (isRefresh) setRefreshing(false);
            else setLoading(false);
        }
    };

    const onRefresh = useCallback(() => {
        setRefreshing(true);
        fetchReports(true);
    }, []);

    const showAlert = (title, message, type = 'info') => {
        setModalData({ visible: true, title, message, type });
    };

    const closeModal = () => {
        setModalData(prev => ({ ...prev, visible: false }));
        setPendingDeleteId(null);
    };

    const handleEdit = (item) => {
        setDescription(item.description);
        setEditingId(item.id);
        setFormVisible(true);
    };

    const handleAddNew = () => {
        setDescription('');
        setEditingId(null);
        setFormVisible(true);
    };

    const closeForm = () => {
        setDescription('');
        setEditingId(null);
        setFormVisible(false);
    };

    const handleDeletePress = (item) => {
        setPendingDeleteId(item.id);
        showAlert('Delete Report', 'Are you sure you want to delete this report? This action cannot be undone.', 'confirm');
    };

    const confirmDelete = async () => {
        if (!pendingDeleteId || !userPhone) return;

        const db = getFirestore();
        try {
            await deleteDoc(doc(db, 'UsersData', userPhone, 'Reports', pendingDeleteId));
            closeModal();
            await fetchReports(); // Refresh list
        } catch (error) {
            console.error("Delete error:", error);
            closeModal();
            setTimeout(() => showAlert('Error', 'Failed to delete report.', 'error'), 500);
        }
    };

    const SubmitFeedback = async () => {
        if (!description.trim()) {
            showAlert('Validation', 'Please describe the problem before submitting.', 'warning');
            return;
        }

        if (!userPhone) {
            showAlert('Error', 'User session not found. Please login again.', 'error');
            return;
        }

        setLoading(true);
        const db = getFirestore();

        try {
            if (editingId) {
                // Update existing report
                const reportRef = doc(db, 'UsersData', userPhone, 'Reports', editingId);
                await updateDoc(reportRef, {
                    description: description.trim(),
                    updatedAt: new Date(),
                });
            } else {
                // Create new report
                await addDoc(collection(db, 'UsersData', userPhone, 'Reports'), {
                    phone: userPhone,
                    description: description.trim(),
                    createdAt: new Date(),
                    status: 'pending',
                    device: Platform.OS
                });
            }
            closeForm();
            await fetchReports(); // Refresh list
        } catch (error) {
            console.error('Feedback Error:', error);
            showAlert('Error', 'Could not submit feedback. Please try again.', 'error');
        } finally {
            setLoading(false);
        }
    };

    const getStatusColor = (status) => {
        switch (status?.toLowerCase()) {
            case 'resolved': return colors.success;
            case 'viewed': return colors.primary;
            case 'pending': return colors.warning;
            default: return colors.subText;
        }
    };

    const renderHeader = () => (
        <View style={styles.headerContainer}>
            <Text style={[styles.title, { color: colors.text }]}>
                Report a Problem
            </Text>
            <Text style={[styles.subtitle, { color: colors.subText }]}>
                We value your feedback. Let us know how we can improve your experience.
            </Text>
        </View>
    );

    const renderEmptyState = () => (
        <View style={styles.emptyContainer}>
            <Text style={{ fontSize: 50, marginBottom: 10 }}>💬</Text>
            <Text style={[styles.emptyText, { color: colors.subText }]}>No reports yet</Text>
            <Text style={[styles.emptySubText, { color: colors.subText }]}>
                Tap the + button to report an issue.
            </Text>
        </View>
    );

    const renderReportItem = ({ item }) => {
        const date = item.createdAt?.toDate ? item.createdAt.toDate() : new Date(item.createdAt);
        const formattedDate = date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
        const formattedTime = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

        return (
            <View style={[styles.card, { backgroundColor: colors.card, shadowColor: colors.shadow }]}>
                <View style={styles.cardHeader}>
                    <View style={[styles.statusBadge, { backgroundColor: getStatusColor(item.status) + '20' }]}>
                        <View style={[styles.statusDot, { backgroundColor: getStatusColor(item.status) }]} />
                        <Text style={[styles.statusText, { color: getStatusColor(item.status) }]}>
                            {item.status?.toUpperCase() || 'PENDING'}
                        </Text>
                    </View>
                    <Text style={[styles.dateText, { color: colors.subText }]}>
                        {formattedDate} • {formattedTime}
                    </Text>
                </View>

                <Text style={[styles.reportDescription, { color: colors.text }]}>
                    {item.description}
                </Text>

                <View style={[styles.divider, { backgroundColor: colors.divider }]} />

                <View style={styles.cardFooter}>
                    <TouchableOpacity
                        style={styles.actionButton}
                        onPress={() => handleEdit(item)}
                        activeOpacity={0.6}
                    >
                        <Text style={[styles.actionText, { color: colors.primary }]}>Edit</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={styles.actionButton}
                        onPress={() => handleDeletePress(item)}
                        activeOpacity={0.6}
                    >
                        <Text style={[styles.actionText, { color: colors.danger }]}>Delete</Text>
                    </TouchableOpacity>
                </View>
            </View>
        );
    };

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
            <StatusBar
                barStyle={isDark ? 'light-content' : 'dark-content'}
                backgroundColor={colors.background}
            />

            <FlatList
                data={reports}
                keyExtractor={(item) => item.id}
                renderItem={renderReportItem}
                ListHeaderComponent={renderHeader}
                ListEmptyComponent={renderEmptyState}
                contentContainerStyle={[styles.scrollContent, reports.length === 0 && { flex: 1 }]} // Ensure empty state centers
                showsVerticalScrollIndicator={false}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={onRefresh}
                        tintColor={colors.primary}
                        colors={[colors.primary]}
                    />
                }
            />

            {/* Floating Action Button */}
            <TouchableOpacity
                style={[styles.fab, { backgroundColor: colors.primary, shadowColor: colors.shadow }]}
                onPress={handleAddNew}
                activeOpacity={0.8}
            >
                <Text style={{ fontSize: 30, color: '#FFF', marginTop: -2 }}>+</Text>
            </TouchableOpacity>

            {/* Form Modal */}
            <Modal
                visible={formVisible}
                animationType="slide"
                transparent={true}
                onRequestClose={closeForm}
            >
                <KeyboardAvoidingView
                    behavior={Platform.OS === "ios" ? "padding" : "height"}
                    style={styles.modalOverlay}
                >
                    <TouchableOpacity style={styles.modalBackdrop} onPress={closeForm} activeOpacity={1} />
                    <View style={[styles.formModalContent, { backgroundColor: colors.modalBg }]}>
                        <View style={styles.dragIndicator} />

                        <View style={styles.formHeader}>
                            <Text style={[styles.formTitle, { color: colors.text }]}>
                                {editingId ? 'Edit Report' : 'New Report'}
                            </Text>
                            <TouchableOpacity onPress={closeForm} style={styles.closeButton}>
                                <Text style={{ fontSize: 20, color: colors.subText }}>✕</Text>
                            </TouchableOpacity>
                        </View>

                        <View style={styles.formGroup}>
                            <Text style={[styles.label, { color: colors.subText }]}>Description</Text>
                            <TextInput
                                style={[styles.input, {
                                    backgroundColor: colors.inputBg,
                                    borderColor: colors.border,
                                    color: colors.text
                                }]}
                                placeholder="Describe the issue in detail..."
                                placeholderTextColor={colors.placeholder}
                                multiline
                                textAlignVertical="top"
                                value={description}
                                onChangeText={setDescription}
                                editable={!loading}
                                autoFocus={true}
                            />
                        </View>

                        <TouchableOpacity
                            style={[styles.primaryButton, { backgroundColor: colors.primary }]}
                            activeOpacity={0.8}
                            onPress={SubmitFeedback}
                            disabled={loading}
                        >
                            {loading ? (
                                <ActivityIndicator color="#fff" />
                            ) : (
                                <Text style={styles.primaryButtonText}>
                                    {editingId ? 'Update Report' : 'Submit Report'}
                                </Text>
                            )}
                        </TouchableOpacity>
                    </View>
                </KeyboardAvoidingView>
            </Modal>

            {/* Custom Alert/Confirm Modal */}
            <Modal
                visible={modalData.visible}
                transparent
                animationType="fade"
                onRequestClose={closeModal}
            >
                <View style={styles.modalOverlay}>
                    <View style={[styles.alertContent, { backgroundColor: colors.modalBg }]}>
                        <View style={[styles.iconCircle, {
                            backgroundColor: modalData.type === 'error' || modalData.type === 'confirm' ? colors.danger + '20' : colors.primary + '20'
                        }]}>
                            <Text style={{ fontSize: 32 }}>
                                {modalData.type === 'confirm' ? '⚠️' : modalData.type === 'error' ? '⚠️' : 'ℹ️'}
                            </Text>
                        </View>

                        <Text style={[styles.modalTitle, { color: colors.text }]}>
                            {modalData.title}
                        </Text>
                        <Text style={[styles.modalMessage, { color: colors.subText }]}>
                            {modalData.message}
                        </Text>

                        {modalData.type === 'confirm' ? (
                            <View style={styles.modalActionRow}>
                                <TouchableOpacity
                                    style={[styles.modalButton, { backgroundColor: colors.inputBg, flex: 1, marginRight: 8 }]}
                                    onPress={closeModal}
                                >
                                    <Text style={[styles.modalButtonText, { color: colors.text }]}>Cancel</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.modalButton, { backgroundColor: colors.danger, flex: 1, marginLeft: 8 }]}
                                    onPress={confirmDelete}
                                >
                                    <Text style={[styles.modalButtonText, { color: '#FFF' }]}>Delete</Text>
                                </TouchableOpacity>
                            </View>
                        ) : (
                            <TouchableOpacity
                                style={[styles.modalButton, { backgroundColor: colors.primary, width: '100%' }]}
                                onPress={closeModal}
                            >
                                <Text style={[styles.modalButtonText, { color: '#FFF' }]}>Okay</Text>
                            </TouchableOpacity>
                        )}
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    scrollContent: { padding: 16, paddingBottom: 100 },

    // Header
    headerContainer: { marginTop: 10, marginBottom: 20 },
    title: { fontSize: 28, fontWeight: '700', marginBottom: 6 },
    subtitle: { fontSize: 15, lineHeight: 22 },

    // Empty State
    emptyContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 60 },
    emptyText: { fontSize: 18, fontWeight: '600', marginBottom: 8 },
    emptySubText: { fontSize: 14, textAlign: 'center' },

    // FAB
    fab: {
        position: 'absolute',
        bottom: 30,
        right: 24,
        width: 56,
        height: 56,
        borderRadius: 28,
        alignItems: 'center',
        justifyContent: 'center',
        elevation: 6,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
    },

    // Cards
    card: {
        borderRadius: 16,
        marginBottom: 16,
        padding: 16,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.08,
        shadowRadius: 12,
        elevation: 5,
    },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
    statusBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20 },
    statusDot: { width: 6, height: 6, borderRadius: 3, marginRight: 6 },
    statusText: { fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
    dateText: { fontSize: 12, fontWeight: '500' },
    reportDescription: { fontSize: 15, lineHeight: 22, marginBottom: 12 },
    divider: { height: 1, width: '100%', marginVertical: 10 },
    cardFooter: { flexDirection: 'row', justifyContent: 'flex-end' },
    actionButton: { flexDirection: 'row', alignItems: 'center', marginLeft: 20, paddingVertical: 4 },
    actionText: { fontSize: 14, fontWeight: '600' },

    // Form Modal
    modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
    modalBackdrop: { flex: 1 },
    formModalContent: {
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        padding: 24,
        paddingBottom: 40,
        minHeight: '50%',
        shadowColor: "#000",
        shadowOffset: { width: 0, height: -4 },
        shadowOpacity: 0.1,
        shadowRadius: 12,
        elevation: 10,
    },
    dragIndicator: { width: 40, height: 4, backgroundColor: '#E5E7EB', borderRadius: 2, alignSelf: 'center', marginBottom: 20 },
    formHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
    formTitle: { fontSize: 20, fontWeight: '700' },
    closeButton: { padding: 4 },
    formGroup: { marginBottom: 24 },
    label: { fontSize: 13, fontWeight: '600', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 },
    input: { borderWidth: 1, borderRadius: 12, padding: 16, fontSize: 16, minHeight: 140, textAlignVertical: 'top' },
    primaryButton: { borderRadius: 10, paddingVertical: 14, alignItems: 'center', justifyContent: 'center', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 8, elevation: 4 },
    primaryButtonText: { fontSize: 16, fontWeight: '700', color: '#FFFFFF' },

    // Alert Modal
    alertContent: {
        width: width * 0.85,
        maxWidth: 340,
        borderRadius: 20,
        padding: 24,
        alignItems: 'center',
        alignSelf: 'center',
        marginBottom: 'auto',
        marginTop: 'auto',
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.25,
        shadowRadius: 20,
        elevation: 10,
    },
    iconCircle: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
    modalTitle: { fontSize: 20, fontWeight: '700', marginBottom: 8, textAlign: 'center' },
    modalMessage: { fontSize: 15, textAlign: 'center', marginBottom: 24, lineHeight: 22, opacity: 0.8 },
    modalActionRow: { flexDirection: 'row', width: '100%' },
    modalButton: { paddingVertical: 12, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
    modalButtonText: { fontSize: 16, fontWeight: '600' },
});
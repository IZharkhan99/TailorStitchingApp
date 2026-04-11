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
import { getReports, createReport, updateReport, deleteReport } from '../Services/dataService';
import { useLanguage } from '../ContextAPI/LanguageProvider';
import { useFocusEffect } from '@react-navigation/native';
import { useTheme } from '../ContextAPI/ThemeProvider';
import { getUserSession } from '../Components/getUserSession';

// Enable LayoutAnimation for Android
// Note: setLayoutAnimationEnabledExperimental is a no-op in the New Architecture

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

    const { theme, colors, isDark } = useTheme();
    const { t } = useLanguage();

    // Unified Color Palette removed as it is now in useTheme() hook

    // Fetch User Session and Reports (Cache First Strategy)
    useFocusEffect(
        useCallback(() => {
            fetchReports();
        }, [])
    );

    const fetchReports = async (isRefresh = false) => {
        try {
            const session = await getUserSession();
            const phone = session?.phone;

            if (phone) {
                setUserPhone(phone);
            } else {
                return;
            }

            if (!isRefresh) setLoading(true);

            const { data } = await getReports(phone, isRefresh);
            
            LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
            setReports(data || []);
        } catch (error) {
            console.error("Error fetching reports:", error);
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
        showAlert(t('Delete Report'), t('Are you sure you want to delete this report? This action cannot be undone.'), 'confirm');
    };

    const confirmDelete = async () => {
        if (!pendingDeleteId) return;

        try {
            await deleteReport(pendingDeleteId);
            closeModal();
            await fetchReports();
        } catch (error) {
            console.error("Delete error:", error);
            closeModal();
            setTimeout(() => showAlert(t('Error'), t('Failed to delete report.'), 'error'), 500);
        }
    };

    const SubmitFeedback = async () => {
        if (!description.trim()) {
            showAlert(t('Validation'), t('Please describe the problem before submitting.'), 'warning');
            return;
        }

        if (!userPhone) {
            showAlert(t('Error'), t('User session not found. Please login again.'), 'error');
            return;
        }

        setLoading(true);
        try {
            if (editingId) {
                await updateReport(editingId, {
                    description: description.trim(),
                });
            } else {
                await createReport({
                    user_phone: userPhone,
                    description: description.trim(),
                    status: 'pending',
                    device: Platform.OS
                });
            }
            closeForm();
            await fetchReports();
        } catch (error) {
            console.error('Feedback Error:', error);
            showAlert(t('Error'), t('Could not submit feedback. Please try again.'), 'error');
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
                {t('Report a Problem')}
            </Text>
            <Text style={[styles.subtitle, { color: colors.subText }]}>
                {t('We value your feedback. Let us know how we can improve your experience.')}
            </Text>
        </View>
    );

    const renderEmptyState = () => (
        <View style={styles.emptyContainer}>
            <Text style={{ fontSize: 50, marginBottom: 10 }}>💬</Text>
            <Text style={[styles.emptyText, { color: colors.subText }]}>{t('No reports yet')}</Text>
            <Text style={[styles.emptySubText, { color: colors.subText }]}>
                {t('Tap the + button to report an issue.')}
            </Text>
        </View>
    );

    const renderReportItem = ({ item }) => {
        const date = item.created_at ? new Date(item.created_at) : new Date();
        const formattedDate = date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
        const formattedTime = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

        return (
            <View style={[styles.card, { backgroundColor: colors.card, shadowColor: colors.shadow }]}>
                <View style={styles.cardHeader}>
                    <View style={[styles.statusBadge, { backgroundColor: getStatusColor(item.status) + '20' }]}>
                        <View style={[styles.statusDot, { backgroundColor: getStatusColor(item.status) }]} />
                        <Text style={[styles.statusText, { color: getStatusColor(item.status) }]}>
                            {(item.status || 'PENDING').toUpperCase()}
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
                        <Text style={[styles.actionText, { color: colors.primary }]}>{t('Edit')}</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={styles.actionButton}
                        onPress={() => handleDeletePress(item)}
                        activeOpacity={0.6}
                    >
                        <Text style={[styles.actionText, { color: colors.danger }]}>{t('Delete')}</Text>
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
                                {editingId ? t('Edit Report') : t('New Report')}
                            </Text>
                            <TouchableOpacity onPress={closeForm} style={styles.closeButton}>
                                <Text style={{ fontSize: 20, color: colors.subText }}>✕</Text>
                            </TouchableOpacity>
                        </View>

                        <View style={styles.formGroup}>
                            <Text style={[styles.label, { color: colors.subText }]}>{t('Description')}</Text>
                            <TextInput
                                style={[styles.input, {
                                    backgroundColor: colors.inputBg,
                                    borderColor: colors.border,
                                    color: colors.text
                                }]}
                                placeholder={t('Describe the issue in detail...')}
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
                                    {editingId ? t('Update Report') : t('Submit Report')}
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
                                    <Text style={[styles.modalButtonText, { color: colors.text }]}>{t('Cancel')}</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.modalButton, { backgroundColor: colors.danger, flex: 1, marginLeft: 8 }]}
                                    onPress={confirmDelete}
                                >
                                    <Text style={[styles.modalButtonText, { color: '#FFF' }]}>{t('Delete')}</Text>
                                </TouchableOpacity>
                            </View>
                        ) : (
                            <TouchableOpacity
                                style={[styles.modalButton, { backgroundColor: colors.primary, width: '100%' }]}
                                onPress={closeModal}
                            >
                                <Text style={[styles.modalButtonText, { color: '#FFF' }]}>{t('Okay')}</Text>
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
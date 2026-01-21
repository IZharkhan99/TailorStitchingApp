import React, { useState, useMemo } from 'react';
import {
    View,
    Text,
    StyleSheet,
    SafeAreaView,
    TouchableOpacity,
    TextInput,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StatusBar
} from 'react-native';
import { useTheme } from '../ContextAPI/ThemeProvider';

export default function ReportProblem({ navigation }) {
    const [description, setDescription] = useState('');
    const { theme } = useTheme();
    const isDark = theme === 'dark';

    // Unified Color Palette based on Reference (EditProfile.js)
    const colors = useMemo(() => ({
        background: isDark ? '#121212' : '#F8F9FA',
        card: isDark ? '#1E1E1E' : '#FFFFFF',
        text: isDark ? '#FFFFFF' : '#111827',
        subText: isDark ? '#A1A1A1' : '#6B7280',
        inputBg: isDark ? '#2C2C2C' : '#FFFFFF',
        placeholder: isDark ? '#666666' : '#9CA3AF',
        border: isDark ? '#333333' : '#E5E7EB',
        primary: '#007AFF',
        shadow: isDark ? '#000000' : '#1F2937',
        buttonText: '#FFFFFF'
    }), [isDark]);

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
            <StatusBar
                barStyle={isDark ? 'light-content' : 'dark-content'}
                backgroundColor={colors.background}
            />
            <KeyboardAvoidingView
                behavior={Platform.OS === "ios" ? "padding" : "height"}
                style={styles.keyboardView}
            >
                <ScrollView
                    contentContainerStyle={styles.scrollContent}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                >
                    <View style={styles.header}>
                        <Text style={[styles.title, { color: colors.text }]}>Your feedback matters!</Text>
                        <Text style={[styles.subtitle, { color: colors.subText }]}>Share your thoughts so we can improve.</Text>
                    </View>

                    <View style={styles.formGroup}>
                        <Text style={[styles.label, { color: colors.text }]}>Explain the problem</Text>
                        <TextInput
                            style={[styles.input, {
                                backgroundColor: colors.inputBg,
                                borderColor: colors.border,
                                color: colors.text
                            }]}
                            placeholder="Describe the issue you are facing..."
                            placeholderTextColor={colors.placeholder}
                            multiline
                            numberOfLines={6}
                            textAlignVertical="top"
                            value={description}
                            onChangeText={setDescription}
                        />
                    </View>

                    <View style={styles.footer}>
                        <TouchableOpacity
                            style={[styles.button, { backgroundColor: colors.primary, shadowColor: colors.primary }]}
                            activeOpacity={0.8}
                        >
                            <Text style={[styles.buttonText, { color: colors.buttonText }]}>Submit</Text>
                        </TouchableOpacity>
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    keyboardView: {
        flex: 1,
    },
    scrollContent: {
        flexGrow: 1,
        padding: 24,
    },
    header: {
        marginTop: 20,
        marginBottom: 32,
    },
    title: {
        fontSize: 28,
        fontWeight: '700',
        marginBottom: 8,
    },
    subtitle: {
        fontSize: 16,
        lineHeight: 24,
    },
    formGroup: {
        marginBottom: 24,
        flex: 1,
    },
    label: {
        fontSize: 16,
        fontWeight: '600',
        marginBottom: 12,
    },
    input: {
        borderWidth: 1,
        borderRadius: 12,
        padding: 16,
        fontSize: 16,
        minHeight: 160,
    },
    footer: {
        marginTop: 'auto',
        paddingBottom: 10,
    },
    button: {
        borderRadius: 12,
        paddingVertical: 16,
        alignItems: 'center',
        justifyContent: 'center',
        shadowOffset: {
            width: 0,
            height: 4,
        },
        shadowOpacity: 0.2,
        shadowRadius: 8,
        elevation: 4,
    },
    buttonText: {
        fontSize: 16,
        fontWeight: '600',
        letterSpacing: 0.5,
    },
});
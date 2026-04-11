import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Image,
  SafeAreaView,
  ActivityIndicator,
  StatusBar,
  Dimensions
} from 'react-native';
import { getHistory } from '../Services/dataService';
import { useLanguage } from '../ContextAPI/LanguageProvider';
import { useFocusEffect } from '@react-navigation/native';
import { getUserSession } from '../Components/getUserSession';
import { useTheme } from '../ContextAPI/ThemeProvider';

const { width } = Dimensions.get('window');

// Placeholder for avatar if image is missing
const PLACEHOLDER_AVATAR = 'https://via.placeholder.com/150';

const CustomerHistory = () => {
  const { theme, colors, isDark } = useTheme();
  const { t } = useLanguage();

  // Unified Color Palette removed as it is now in useTheme() hook

  const [finishedOrders, setFinishedOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  useFocusEffect(
    useCallback(() => {
      fetchFinishedOrders();
    }, [])
  );

  // Optimized: Cache-First Strategy
  async function fetchFinishedOrders() {
    try {
      setLoading(true);
      const session = await getUserSession();
      const uniquePhone = session?.phone;
      if (!uniquePhone) return;

      const { data } = await getHistory(uniquePhone);
      
      const grouped = {};
      (data || []).forEach(order => {
        const key = `${order.name || 'Unknown'}|${order.phone || 'No Phone'}`;
        
        if (!grouped[key]) {
          grouped[key] = {
            id: order.id,
            name: order.name || 'Unknown User',
            phone: order.phone || '',
            address: order.address || '',
            image: order.image || null,
            orders: [order],
          };
        } else {
          grouped[key].orders.push(order);
        }
      });

      setFinishedOrders(Object.values(grouped));
    } catch (e) {
      console.error('Error fetching history:', e);
    } finally {
      setLoading(false);
    }
  }

  const renderItem = ({ item }) => {
    // Calculate stats
    const totalPaid = item.orders.reduce((sum, order) => {
      const paid = order.paid_amount || order.AmountStatus?.Paid || 0;
      return sum + parseInt(paid);
    }, 0);
    const totalOrders = item.orders.length;
    
    // Get latest completion date for display
    const lastDate = item.orders[0]?.delivery_date || item.orders[0]?.CompletedAt || '';

    return (
      <View style={[styles.compactCard, { backgroundColor: colors.card, shadowColor: colors.shadow }]}>
        <View style={styles.cardContent}>
          {/* Avatar Section */}
          <Image 
            source={item.image ? { uri: item.image } : { uri: PLACEHOLDER_AVATAR }} 
            style={[styles.avatar, { borderColor: colors.border }]} 
          />
          
          {/* Info Section */}
          <View style={styles.infoContainer}>
            <View style={styles.headerRow}>
                <Text style={[styles.nameText, { color: colors.text }]} numberOfLines={1}>{item.name}</Text>
                <Text style={[styles.dateText, { color: colors.subText }]}>{lastDate}</Text>
            </View>
            
            <Text style={[styles.phoneText, { color: colors.subText }]}>{item.phone}</Text>
            {item.address ? (
                <Text style={[styles.addressText, { color: colors.subText }]} numberOfLines={1}>
                  {item.address}
                </Text>
            ) : null}
          </View>
        </View>

        {/* Compact Stats Row */}
        <View style={[styles.statsRow, { borderTopColor: colors.border, backgroundColor: colors.badgeBg }]}>
            <View style={styles.statItem}>
               <Text style={[styles.statLabel, { color: colors.subText }]}>{t('Total Orders')}</Text>
               <Text style={[styles.statValue, { color: colors.text }]}>{totalOrders}</Text>
            </View>
            <View style={[styles.verticalDivider, { backgroundColor: colors.border }]} />
            <View style={styles.statItem}>
               <Text style={[styles.statLabel, { color: colors.subText }]}>{t('Total Paid')}</Text>
               <Text style={[styles.statValue, { color: colors.success }]}>Rs. {totalPaid}</Text>
            </View>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.background} />
      
      {loading ? (
        <View style={styles.centerLoading}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={finishedOrders}
          renderItem={renderItem}
          keyExtractor={(item, index) => item.id + index}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={[styles.emptyText, { color: colors.subText }]}>{t('No finished orders found.')}</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
};

export default CustomerHistory;

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  listContent: {
    padding: 16,
  },
  centerLoading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  // Compact Card Styles
  compactCard: {
    borderRadius: 12,
    marginBottom: 12,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 3,
    overflow: 'hidden', // Ensures stats row clips correctly
  },
  cardContent: {
    flexDirection: 'row',
    padding: 12,
    alignItems: 'center',
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1,
    marginRight: 12,
    backgroundColor: '#eee',
  },
  infoContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  nameText: {
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
    marginRight: 8,
  },
  dateText: {
    fontSize: 11,
    fontWeight: '500',
  },
  phoneText: {
    fontSize: 13,
    marginBottom: 2,
  },
  addressText: {
    fontSize: 12,
    opacity: 0.8,
  },
  // Stats Footer
  statsRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  statItem: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  verticalDivider: {
    width: 1,
    height: '100%',
  },
  statLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
  statValue: {
    fontSize: 13,
    fontWeight: '700',
  },
  emptyContainer: {
    marginTop: 50,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 16,
  },
});
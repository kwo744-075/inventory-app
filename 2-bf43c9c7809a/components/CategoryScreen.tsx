
import React, { useState, useEffect, useCallback } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  Pressable, 
  TextInput, 
  Alert,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { Stack } from 'expo-router';
import { colors } from '@/styles/commonStyles';
import { InventoryCategory, ItemNumberEntry } from '@/types/inventory';
import { IconSymbol } from '@/components/IconSymbol';
import { useInventory } from '@/contexts/InventoryContext';
import { exportCategoryToExcel } from '@/utils/excelExport';
import InventoryGrid from '@/components/InventoryGrid';

interface CategoryScreenProps {
  category: InventoryCategory;
  title: string;
  icon: string;
  placeholderExample: string;
}

export default function CategoryScreen({
  category,
  title,
  icon,
  placeholderExample,
}: CategoryScreenProps) {
  const { 
    getItemNumbersByCategory, 
    addItemNumber, 
    updateItemNumber, 
    deleteItemNumber,
    forceRefresh 
  } = useInventory();
  
  const [itemNumbers, setItemNumbers] = useState<ItemNumberEntry[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filteredItems, setFilteredItems] = useState<ItemNumberEntry[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const refreshData = useCallback(() => {
    console.log(`🔄 Refreshing data for ${category}...`);
    const items = getItemNumbersByCategory(category);
    setItemNumbers(items);
    console.log(`✅ Loaded ${items.length} items for ${category}`);
  }, [category, getItemNumbersByCategory]);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  useEffect(() => {
    if (searchQuery.trim() === '') {
      setFilteredItems(itemNumbers);
    } else {
      const query = searchQuery.toLowerCase();
      const filtered = itemNumbers.filter(item =>
        item.itemNumber.toLowerCase().includes(query) ||
        item.productName?.toLowerCase().includes(query)
      );
      setFilteredItems(filtered);
    }
  }, [searchQuery, itemNumbers]);

  const handleAddItemNumber = () => {
    try {
      const newItem: Omit<ItemNumberEntry, 'id'> = {
        itemNumber: '',
        productName: '',
        floorCount: 0,
        storageCount: 0,
        totalCount: 0,
        category,
      };

      addItemNumber(newItem);
      refreshData();
      console.log('➕ Added new item entry');
    } catch (error) {
      console.error('❌ Error adding item:', error);
      Alert.alert('Error', 'Failed to add new item');
    }
  };

  const handleDeleteItemNumber = (id: string) => {
    try {
      console.log('🗑️ Deleting item:', id);
      
      deleteItemNumber(id);
      refreshData();
      forceRefresh();
      
      console.log('✅ Item deleted successfully');
    } catch (error) {
      console.error('❌ Error deleting item:', error);
      Alert.alert('Error', 'Failed to delete item');
    }
  };

  const handleItemNumberChange = (id: string, field: keyof ItemNumberEntry, value: string | number) => {
    try {
      const updates: Partial<ItemNumberEntry> = { [field]: value };
      
      const item = itemNumbers.find(i => i.id === id);
      if (item) {
        if (field === 'floorCount' || field === 'storageCount') {
          const floorCount = field === 'floorCount' ? (value as number) : item.floorCount;
          const storageCount = field === 'storageCount' ? (value as number) : item.storageCount;
          updates.totalCount = floorCount + storageCount;
        }
      }
      
      updateItemNumber(id, updates);
      refreshData();
    } catch (error) {
      console.error('❌ Error updating item:', error);
    }
  };

  const handleExportCategory = async () => {
    try {
      setIsLoading(true);
      console.log(`📤 Exporting ${title}...`);
      
      const success = await exportCategoryToExcel(title, itemNumbers, []);
      
      if (success) {
        Alert.alert('✅ Export Complete', `Successfully exported ${itemNumbers.length} items from ${title}`);
      }
    } catch (error) {
      console.error('❌ Export error:', error);
      Alert.alert('❌ Export Error', 'Failed to export category');
    } finally {
      setIsLoading(false);
    }
  };

  const clearSearch = () => {
    setSearchQuery('');
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: title,
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.text,
        }}
      />

      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={styles.stickyHeader}>
          <View style={styles.headerTop}>
            <View style={styles.headerLeft}>
              <IconSymbol name={icon} size={28} color={colors.primary} />
              <View>
                <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
                <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
                  {itemNumbers.length} items • Total: {itemNumbers.reduce((sum, item) => sum + item.totalCount, 0)}
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.searchContainer}>
            <IconSymbol name="magnifyingglass" size={16} color={colors.textSecondary} />
            <TextInput
              style={[styles.searchInput, { color: colors.text }]}
              placeholder="Search items..."
              placeholderTextColor={colors.textSecondary}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery.length > 0 && (
              <Pressable onPress={clearSearch}>
                <IconSymbol name="xmark.circle.fill" size={18} color={colors.textSecondary} />
              </Pressable>
            )}
          </View>

          <View style={styles.actionsRow}>
            <Pressable
              style={[styles.actionButton, { backgroundColor: colors.primary }]}
              onPress={handleAddItemNumber}
              disabled={isLoading}
            >
              <IconSymbol name="plus.circle.fill" size={16} color="white" />
              <Text style={styles.actionButtonText}>Add Row</Text>
            </Pressable>

            <Pressable
              style={[styles.actionButton, { backgroundColor: colors.accent }]}
              onPress={handleExportCategory}
              disabled={isLoading}
            >
              <IconSymbol name="square.and.arrow.up" size={16} color="white" />
              <Text style={styles.actionButtonText}>Export</Text>
            </Pressable>
          </View>
        </View>

        {isLoading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={[styles.loadingText, { color: colors.textSecondary }]}>
              Loading...
            </Text>
          </View>
        ) : (
          <InventoryGrid
            items={filteredItems}
            onUpdateItem={handleItemNumberChange}
            onDeleteItem={handleDeleteItemNumber}
            placeholderExample={placeholderExample}
          />
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  stickyHeader: {
    padding: 16,
    gap: 12,
    borderBottomWidth: 2,
    borderBottomColor: colors.border,
    backgroundColor: colors.background,
    zIndex: 1000,
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.cardSecondary,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    borderRadius: 10,
    gap: 6,
  },
  actionButtonText: {
    color: 'white',
    fontSize: 14,
    fontWeight: '600',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 14,
  },
});

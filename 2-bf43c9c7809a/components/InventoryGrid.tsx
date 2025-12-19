
import React, { useState, useRef, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  ScrollView,
  Pressable,
  Platform,
  Alert,
} from 'react-native';
import { GlassView } from 'expo-glass-effect';
import { colors } from '@/styles/commonStyles';
import { ItemNumberEntry } from '@/types/inventory';
import { IconSymbol } from '@/components/IconSymbol';

interface InventoryGridProps {
  items: ItemNumberEntry[];
  onUpdateItem: (id: string, field: keyof ItemNumberEntry, value: string | number) => void;
  onDeleteItem: (id: string) => void;
  placeholderExample: string;
}

interface InputRef {
  id: string;
  field: string;
  ref: TextInput | null;
}

export default function InventoryGrid({
  items,
  onUpdateItem,
  onDeleteItem,
  placeholderExample,
}: InventoryGridProps) {
  const inputRefs = useRef<Map<string, TextInput>>(new Map());
  const scrollViewRef = useRef<ScrollView>(null);
  const [focusedInput, setFocusedInput] = useState<string | null>(null);

  const getInputKey = (itemId: string, field: string) => `${itemId}-${field}`;

  const setInputRef = useCallback((itemId: string, field: string, ref: TextInput | null) => {
    const key = getInputKey(itemId, field);
    if (ref) {
      inputRefs.current.set(key, ref);
    } else {
      inputRefs.current.delete(key);
    }
  }, []);

  const focusNextInput = useCallback((currentItemId: string, currentField: string) => {
    const currentIndex = items.findIndex(item => item.id === currentItemId);
    if (currentIndex === -1) return;

    const fieldOrder = ['itemNumber', 'productName', 'floorCount', 'storageCount'];
    const currentFieldIndex = fieldOrder.indexOf(currentField);

    let nextItemId: string;
    let nextField: string;

    if (currentFieldIndex < fieldOrder.length - 1) {
      nextItemId = currentItemId;
      nextField = fieldOrder[currentFieldIndex + 1];
    } else {
      if (currentIndex < items.length - 1) {
        nextItemId = items[currentIndex + 1].id;
        nextField = fieldOrder[0];
      } else {
        return;
      }
    }

    const nextKey = getInputKey(nextItemId, nextField);
    const nextInput = inputRefs.current.get(nextKey);

    if (nextInput) {
      setTimeout(() => {
        nextInput.focus();
        setFocusedInput(nextKey);
      }, 50);
    }
  }, [items]);

  const handleDeleteItem = (id: string, itemNumber: string) => {
    Alert.alert(
      'Delete Item',
      `Are you sure you want to delete "${itemNumber}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            console.log('🗑️ Quick delete triggered for:', itemNumber);
            onDeleteItem(id);
          },
        },
      ]
    );
  };

  const renderGridHeader = () => (
    <View style={styles.gridHeader}>
      <View style={styles.headerCell} />
      <View style={[styles.headerCell, styles.itemNumberColumn]}>
        <Text style={[styles.headerText, { color: colors.text }]}>Item Number</Text>
      </View>
      <View style={[styles.headerCell, styles.productNameColumn]}>
        <Text style={[styles.headerText, { color: colors.text }]}>Product Name</Text>
      </View>
      <View style={[styles.headerCell, styles.countColumn]}>
        <Text style={[styles.headerText, { color: colors.text }]}>Floor</Text>
      </View>
      <View style={[styles.headerCell, styles.countColumn]}>
        <Text style={[styles.headerText, { color: colors.text }]}>Storage</Text>
      </View>
      <View style={[styles.headerCell, styles.countColumn]}>
        <Text style={[styles.headerText, { color: colors.text }]}>Total</Text>
      </View>
      <View style={[styles.headerCell, styles.actionColumn]}>
        <Text style={[styles.headerText, { color: colors.text }]}>Action</Text>
      </View>
    </View>
  );

  const renderGridRow = (item: ItemNumberEntry, index: number) => {
    const itemNumberKey = getInputKey(item.id, 'itemNumber');
    const productNameKey = getInputKey(item.id, 'productName');
    const floorCountKey = getInputKey(item.id, 'floorCount');
    const storageCountKey = getInputKey(item.id, 'storageCount');

    return (
      <View key={item.id} style={styles.gridRow}>
        <View style={styles.indexCell}>
          <Text style={[styles.indexText, { color: colors.textSecondary }]}>
            {index + 1}
          </Text>
        </View>

        <View style={[styles.gridCell, styles.itemNumberColumn]}>
          <TextInput
            ref={(ref) => setInputRef(item.id, 'itemNumber', ref)}
            style={[
              styles.gridInput,
              { 
                color: colors.text, 
                borderColor: focusedInput === itemNumberKey ? colors.primary : colors.border 
              }
            ]}
            placeholder={placeholderExample}
            placeholderTextColor={colors.textSecondary}
            value={item.itemNumber}
            onChangeText={(text) => onUpdateItem(item.id, 'itemNumber', text)}
            onFocus={() => setFocusedInput(itemNumberKey)}
            onBlur={() => setFocusedInput(null)}
            onSubmitEditing={() => focusNextInput(item.id, 'itemNumber')}
            returnKeyType="next"
            blurOnSubmit={false}
          />
        </View>

        <View style={[styles.gridCell, styles.productNameColumn]}>
          <TextInput
            ref={(ref) => setInputRef(item.id, 'productName', ref)}
            style={[
              styles.gridInput,
              { 
                color: colors.text, 
                borderColor: focusedInput === productNameKey ? colors.primary : colors.border 
              }
            ]}
            placeholder="Product name"
            placeholderTextColor={colors.textSecondary}
            value={item.productName || ''}
            onChangeText={(text) => onUpdateItem(item.id, 'productName', text)}
            onFocus={() => setFocusedInput(productNameKey)}
            onBlur={() => setFocusedInput(null)}
            onSubmitEditing={() => focusNextInput(item.id, 'productName')}
            returnKeyType="next"
            blurOnSubmit={false}
          />
        </View>

        <View style={[styles.gridCell, styles.countColumn]}>
          <TextInput
            ref={(ref) => setInputRef(item.id, 'floorCount', ref)}
            style={[
              styles.gridInput,
              styles.countInput,
              { 
                color: colors.text, 
                borderColor: focusedInput === floorCountKey ? colors.primary : colors.border 
              }
            ]}
            placeholder="0"
            placeholderTextColor={colors.textSecondary}
            value={item.floorCount.toString()}
            onChangeText={(text) => onUpdateItem(item.id, 'floorCount', parseInt(text) || 0)}
            onFocus={() => setFocusedInput(floorCountKey)}
            onBlur={() => setFocusedInput(null)}
            onSubmitEditing={() => focusNextInput(item.id, 'floorCount')}
            keyboardType="number-pad"
            returnKeyType="next"
            blurOnSubmit={false}
          />
        </View>

        <View style={[styles.gridCell, styles.countColumn]}>
          <TextInput
            ref={(ref) => setInputRef(item.id, 'storageCount', ref)}
            style={[
              styles.gridInput,
              styles.countInput,
              { 
                color: colors.text, 
                borderColor: focusedInput === storageCountKey ? colors.primary : colors.border 
              }
            ]}
            placeholder="0"
            placeholderTextColor={colors.textSecondary}
            value={item.storageCount.toString()}
            onChangeText={(text) => onUpdateItem(item.id, 'storageCount', parseInt(text) || 0)}
            onFocus={() => setFocusedInput(storageCountKey)}
            onBlur={() => setFocusedInput(null)}
            onSubmitEditing={() => focusNextInput(item.id, 'storageCount')}
            keyboardType="number-pad"
            returnKeyType="next"
            blurOnSubmit={false}
          />
        </View>

        <View style={[styles.gridCell, styles.countColumn]}>
          <View style={[styles.totalCell, { backgroundColor: colors.cardSecondary }]}>
            <Text style={[styles.totalText, { color: colors.text }]}>
              {item.totalCount}
            </Text>
          </View>
        </View>

        <View style={[styles.gridCell, styles.actionColumn]}>
          <Pressable
            style={[styles.deleteButton, { backgroundColor: '#FF3B30' }]}
            onPress={() => handleDeleteItem(item.id, item.itemNumber)}
          >
            <IconSymbol name="trash.fill" size={14} color="white" />
          </Pressable>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {renderGridHeader()}
      <ScrollView
        ref={scrollViewRef}
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={true}
        keyboardShouldPersistTaps="handled"
      >
        {items.length === 0 ? (
          <View style={styles.emptyState}>
            <IconSymbol name="tray.fill" size={48} color={colors.textSecondary} />
            <Text style={[styles.emptyStateText, { color: colors.textSecondary }]}>
              No items yet. Add your first item or import from CSV!
            </Text>
          </View>
        ) : (
          items.map((item, index) => renderGridRow(item, index))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  gridHeader: {
    flexDirection: 'row',
    backgroundColor: colors.cardSecondary,
    borderBottomWidth: 2,
    borderBottomColor: colors.border,
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  headerCell: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  headerText: {
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  itemNumberColumn: {
    width: 140,
  },
  productNameColumn: {
    flex: 1,
    minWidth: 150,
  },
  countColumn: {
    width: 80,
  },
  actionColumn: {
    width: 60,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 100,
  },
  gridRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingVertical: 8,
    paddingHorizontal: 8,
    backgroundColor: colors.background,
  },
  indexCell: {
    width: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  indexText: {
    fontSize: 12,
    fontWeight: '600',
  },
  gridCell: {
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  gridInput: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 8,
    fontSize: 13,
    backgroundColor: colors.card,
  },
  countInput: {
    textAlign: 'center',
  },
  totalCell: {
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  totalText: {
    fontSize: 13,
    fontWeight: '700',
  },
  deleteButton: {
    padding: 8,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
    gap: 12,
  },
  emptyStateText: {
    fontSize: 15,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
});

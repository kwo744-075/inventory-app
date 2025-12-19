
import React, { createContext, useContext, useState, ReactNode, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { InventoryItem, InventoryCategory, ItemNumberEntry, CategoryManagement, CSVUploadResult } from '@/types/inventory';

interface InventoryContextType {
  items: InventoryItem[];
  itemNumbers: ItemNumberEntry[];
  categories: CategoryManagement[];
  addItem: (item: Omit<InventoryItem, 'id' | 'createdAt' | 'updatedAt'>) => void;
  updateItem: (id: string, updates: Partial<InventoryItem>) => void;
  deleteItem: (id: string) => void;
  getItemsByCategory: (category: InventoryCategory) => InventoryItem[];
  getAllItems: () => InventoryItem[];
  addItemNumber: (itemNumber: Omit<ItemNumberEntry, 'id'>) => void;
  updateItemNumber: (id: string, updates: Partial<ItemNumberEntry>) => void;
  deleteItemNumber: (id: string) => void;
  getItemNumbersByCategory: (category: InventoryCategory) => ItemNumberEntry[];
  getAllItemNumbers: () => ItemNumberEntry[];
  addCategory: (category: Omit<CategoryManagement, 'id' | 'createdAt' | 'updatedAt'>) => string;
  updateCategory: (id: string, updates: Partial<CategoryManagement>) => void;
  deleteCategory: (id: string) => void;
  toggleCategoryLock: (id: string) => void;
  uploadCSV: (csvData: string) => Promise<CSVUploadResult>;
  resetFloorCounts: () => Promise<void>;
  resetStorageCounts: () => Promise<void>;
  resetItemNumbers: () => Promise<void>;
  isAutoSaving: boolean;
  lastSaved: Date | null;
  forceRefresh: () => void;
  markExportSnapshot: () => Promise<void>;
  getAdjustedItems: () => ItemNumberEntry[];
  lastExportDate: Date | null;
}

const InventoryContext = createContext<InventoryContextType | undefined>(undefined);

export const useInventory = () => {
  const context = useContext(InventoryContext);
  if (!context) {
    throw new Error('useInventory must be used within an InventoryProvider');
  }
  return context;
};

interface InventoryProviderProps {
  children: ReactNode;
}

const STORAGE_KEYS = {
  ITEMS: '@inventory_items',
  ITEM_NUMBERS: '@inventory_item_numbers',
  CATEGORIES: '@inventory_categories',
  LAST_SAVED: '@inventory_last_saved',
  EXPORT_SNAPSHOT: '@inventory_export_snapshot',
  LAST_EXPORT_DATE: '@inventory_last_export_date',
};

const DEFAULT_CATEGORIES: CategoryManagement[] = [
  {
    id: 'oils',
    name: 'Oils',
    icon: 'drop.fill',
    color: '#007AFF',
    isLocked: true,
    isCustom: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: 'oil-filters',
    name: 'Oil Filters',
    icon: 'circle.hexagongrid.fill',
    color: '#FF9500',
    isLocked: true,
    isCustom: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: 'air-filters',
    name: 'Air Filters',
    icon: 'wind',
    color: '#5856D6',
    isLocked: true,
    isCustom: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: 'cabin-filters',
    name: 'Cabin Filters',
    icon: 'car.fill',
    color: '#34C759',
    isLocked: true,
    isCustom: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: 'wipers',
    name: 'Wipers',
    icon: 'drop.triangle.fill',
    color: '#FF3B30',
    isLocked: true,
    isCustom: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: 'misc',
    name: 'Miscellaneous',
    icon: 'ellipsis.circle.fill',
    color: '#8E8E93',
    isLocked: true,
    isCustom: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
];

export const InventoryProvider: React.FC<InventoryProviderProps> = ({ children }) => {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [itemNumbers, setItemNumbers] = useState<ItemNumberEntry[]>([]);
  const [categories, setCategories] = useState<CategoryManagement[]>(DEFAULT_CATEGORIES);
  const [isAutoSaving, setIsAutoSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [exportSnapshot, setExportSnapshot] = useState<ItemNumberEntry[]>([]);
  const [lastExportDate, setLastExportDate] = useState<Date | null>(null);

  const forceRefresh = useCallback(() => {
    console.log('🔄 Force refresh triggered');
    setRefreshTrigger(prev => prev + 1);
  }, []);

  const manualSave = useCallback(async (itemsToSave: InventoryItem[], itemNumbersToSave: ItemNumberEntry[], categoriesToSave: CategoryManagement[]) => {
    try {
      console.log('💾 Manual save starting...');
      setIsAutoSaving(true);
      const currentTime = new Date();
      
      await AsyncStorage.multiSet([
        [STORAGE_KEYS.ITEMS, JSON.stringify(itemsToSave)],
        [STORAGE_KEYS.ITEM_NUMBERS, JSON.stringify(itemNumbersToSave)],
        [STORAGE_KEYS.CATEGORIES, JSON.stringify(categoriesToSave)],
        [STORAGE_KEYS.LAST_SAVED, currentTime.toISOString()],
      ]);

      setLastSaved(currentTime);
      console.log('✅ Manual save completed at:', currentTime.toLocaleTimeString());
    } catch (error) {
      console.error('❌ Error in manual save:', error);
      throw error;
    } finally {
      setIsAutoSaving(false);
    }
  }, []);

  const autoSave = useCallback(async (itemsToSave?: InventoryItem[], itemNumbersToSave?: ItemNumberEntry[], categoriesToSave?: CategoryManagement[]) => {
    try {
      setIsAutoSaving(true);
      const currentTime = new Date();
      
      const dataToSave = {
        items: itemsToSave || items,
        itemNumbers: itemNumbersToSave || itemNumbers,
        categories: categoriesToSave || categories,
        lastSaved: currentTime.toISOString(),
      };

      await AsyncStorage.multiSet([
        [STORAGE_KEYS.ITEMS, JSON.stringify(dataToSave.items)],
        [STORAGE_KEYS.ITEM_NUMBERS, JSON.stringify(dataToSave.itemNumbers)],
        [STORAGE_KEYS.CATEGORIES, JSON.stringify(dataToSave.categories)],
        [STORAGE_KEYS.LAST_SAVED, dataToSave.lastSaved],
      ]);

      setLastSaved(currentTime);
      console.log('Auto-saved inventory data at:', currentTime.toLocaleTimeString());
    } catch (error) {
      console.error('Error auto-saving data:', error);
      throw error;
    } finally {
      setIsAutoSaving(false);
    }
  }, [items, itemNumbers, categories]);

  const markExportSnapshot = async (): Promise<void> => {
    try {
      console.log('📸 Creating export snapshot...');
      const currentTime = new Date();
      const snapshot = JSON.parse(JSON.stringify(itemNumbers));
      
      await AsyncStorage.multiSet([
        [STORAGE_KEYS.EXPORT_SNAPSHOT, JSON.stringify(snapshot)],
        [STORAGE_KEYS.LAST_EXPORT_DATE, currentTime.toISOString()],
      ]);
      
      setExportSnapshot(snapshot);
      setLastExportDate(currentTime);
      
      console.log('✅ Export snapshot created with', snapshot.length, 'items at', currentTime.toLocaleTimeString());
    } catch (error) {
      console.error('❌ Error creating export snapshot:', error);
    }
  };

  const getAdjustedItems = (): ItemNumberEntry[] => {
    if (exportSnapshot.length === 0) {
      console.log('📊 No export snapshot available, all items considered new');
      return itemNumbers;
    }

    const adjustedItems: ItemNumberEntry[] = [];
    
    itemNumbers.forEach(currentItem => {
      const snapshotItem = exportSnapshot.find(snap => snap.itemNumber === currentItem.itemNumber);
      
      if (!snapshotItem) {
        adjustedItems.push(currentItem);
        console.log('🆕 New item since last export:', currentItem.itemNumber);
      } else {
        const floorChanged = currentItem.floorCount !== snapshotItem.floorCount;
        const storageChanged = currentItem.storageCount !== snapshotItem.storageCount;
        const nameChanged = currentItem.productName !== snapshotItem.productName;
        
        if (floorChanged || storageChanged || nameChanged) {
          adjustedItems.push(currentItem);
          console.log('🔄 Adjusted item since last export:', currentItem.itemNumber, {
            floorChanged,
            storageChanged,
            nameChanged
          });
        }
      }
    });
    
    console.log('📊 Found', adjustedItems.length, 'adjusted items out of', itemNumbers.length, 'total items');
    return adjustedItems;
  };

  const loadData = async () => {
    try {
      const [storedItems, storedItemNumbers, storedCategories, storedLastSaved, storedExportSnapshot, storedLastExportDate] = await AsyncStorage.multiGet([
        STORAGE_KEYS.ITEMS,
        STORAGE_KEYS.ITEM_NUMBERS,
        STORAGE_KEYS.CATEGORIES,
        STORAGE_KEYS.LAST_SAVED,
        STORAGE_KEYS.EXPORT_SNAPSHOT,
        STORAGE_KEYS.LAST_EXPORT_DATE,
      ]);

      if (storedItems[1]) {
        const parsedItems = JSON.parse(storedItems[1]);
        const itemsWithDates = parsedItems.map((item: any) => ({
          ...item,
          createdAt: new Date(item.createdAt),
          updatedAt: new Date(item.updatedAt),
        }));
        setItems(itemsWithDates);
        console.log('Loaded', itemsWithDates.length, 'items from storage');
      }

      if (storedItemNumbers[1]) {
        const parsedItemNumbers = JSON.parse(storedItemNumbers[1]);
        setItemNumbers(parsedItemNumbers);
        console.log('Loaded', parsedItemNumbers.length, 'item numbers from storage');
      }

      if (storedCategories[1]) {
        const parsedCategories = JSON.parse(storedCategories[1]);
        const categoriesWithDates = parsedCategories.map((category: any) => ({
          ...category,
          createdAt: new Date(category.createdAt),
          updatedAt: new Date(category.updatedAt),
        }));
        
        const categoriesWithCustomFlag = categoriesWithDates.map((category: any) => {
          const isDefaultCategory = DEFAULT_CATEGORIES.some(defaultCat => defaultCat.id === category.id);
          
          return {
            ...category,
            isCustom: !isDefaultCategory,
          };
        });
        
        setCategories(categoriesWithCustomFlag);
        console.log('Loaded', categoriesWithCustomFlag.length, 'categories from storage');
      } else {
        setCategories(DEFAULT_CATEGORIES);
      }

      if (storedLastSaved[1]) {
        setLastSaved(new Date(storedLastSaved[1]));
      }

      if (storedExportSnapshot[1]) {
        const parsedSnapshot = JSON.parse(storedExportSnapshot[1]);
        setExportSnapshot(parsedSnapshot);
        console.log('Loaded export snapshot with', parsedSnapshot.length, 'items');
      }

      if (storedLastExportDate[1]) {
        setLastExportDate(new Date(storedLastExportDate[1]));
        console.log('Loaded last export date:', new Date(storedLastExportDate[1]).toLocaleString());
      }
    } catch (error) {
      console.error('Error loading data from storage:', error);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (items.length > 0 || itemNumbers.length > 0 || categories.length > 0) {
      autoSave();
    }
  }, [items, itemNumbers, categories, autoSave]);

  const addItem = (itemData: Omit<InventoryItem, 'id' | 'createdAt' | 'updatedAt'>) => {
    const newItem: InventoryItem = {
      ...itemData,
      id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const updatedItems = [...items, newItem];
    setItems(updatedItems);
    console.log('Added item:', newItem);
  };

  const updateItem = (id: string, updates: Partial<InventoryItem>) => {
    const updatedItems = items.map(item => 
      item.id === id 
        ? { ...item, ...updates, updatedAt: new Date() }
        : item
    );
    setItems(updatedItems);
    console.log('Updated item:', id, updates);
  };

  const deleteItem = (id: string) => {
    const updatedItems = items.filter(item => item.id !== id);
    setItems(updatedItems);
    console.log('Deleted item:', id);
  };

  const getItemsByCategory = (category: InventoryCategory) => {
    return items.filter(item => item.category === category);
  };

  const getAllItems = () => {
    return items;
  };

  const addItemNumber = (itemNumberData: Omit<ItemNumberEntry, 'id'>) => {
    const newItemNumber: ItemNumberEntry = {
      ...itemNumberData,
      id: 'in_' + Date.now().toString() + Math.random().toString(36).substr(2, 9),
    };
    const updatedItemNumbers = [...itemNumbers, newItemNumber];
    setItemNumbers(updatedItemNumbers);
    console.log('✅ Added item number:', newItemNumber);
    return newItemNumber;
  };

  const updateItemNumber = (id: string, updates: Partial<ItemNumberEntry>) => {
    console.log('🔄 Updating item number:', id, updates);
    const updatedItemNumbers = itemNumbers.map(itemNumber => 
      itemNumber.id === id 
        ? { ...itemNumber, ...updates }
        : itemNumber
    );
    setItemNumbers(updatedItemNumbers);
    console.log('✅ Updated item number:', id, updates);
  };

  const deleteItemNumber = async (id: string) => {
    console.log('🗑️ Starting deletion for item:', id);
    
    const itemToDelete = itemNumbers.find(item => item.id === id);
    if (!itemToDelete) {
      console.warn('❌ Item not found for deletion:', id);
      return;
    }
    
    console.log('🗑️ Found item to delete:', itemToDelete.itemNumber, itemToDelete.productName);
    
    const updatedItemNumbers = itemNumbers.filter(itemNumber => itemNumber.id !== id);
    console.log('📊 Items before deletion:', itemNumbers.length);
    console.log('📊 Items after deletion:', updatedItemNumbers.length);
    
    setItemNumbers(updatedItemNumbers);
    
    try {
      const currentTime = new Date();
      await AsyncStorage.multiSet([
        [STORAGE_KEYS.ITEM_NUMBERS, JSON.stringify(updatedItemNumbers)],
        [STORAGE_KEYS.LAST_SAVED, currentTime.toISOString()],
      ]);
      
      setLastSaved(currentTime);
      console.log('✅ Successfully deleted item and saved to storage:', id);
      
      forceRefresh();
      
      setTimeout(() => {
        console.log('🔄 Delayed refresh after deletion');
        forceRefresh();
      }, 500);
      
    } catch (error) {
      console.error('❌ Error saving after deletion:', error);
      setItemNumbers(itemNumbers);
      throw error;
    }
  };

  const getItemNumbersByCategory = (category: InventoryCategory) => {
    return itemNumbers.filter(itemNumber => itemNumber.category === category);
  };

  const getAllItemNumbers = () => {
    return itemNumbers;
  };

  const addCategory = (categoryData: Omit<CategoryManagement, 'id' | 'createdAt' | 'updatedAt'>) => {
    const newCategory: CategoryManagement = {
      ...categoryData,
      id: 'cat_' + Date.now().toString() + Math.random().toString(36).substr(2, 9),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const updatedCategories = [...categories, newCategory];
    setCategories(updatedCategories);
    console.log('Added category:', newCategory);
    return newCategory.id; // Return the new category ID
  };

  const updateCategory = (id: string, updates: Partial<CategoryManagement>) => {
    const updatedCategories = categories.map(category => 
      category.id === id 
        ? { ...category, ...updates, updatedAt: new Date() }
        : category
    );
    setCategories(updatedCategories);
    console.log('Updated category:', id, updates);
  };

  const deleteCategory = async (id: string) => {
    console.log('🗑️ Starting deletion process for category ID:', id);
    
    const categoryToDelete = categories.find(cat => cat.id === id);
    if (!categoryToDelete) {
      console.warn('❌ Category not found with ID:', id);
      return;
    }
    
    console.log('🗑️ Found category to delete:', categoryToDelete.name);
    
    if (!categoryToDelete.isCustom) {
      console.warn('❌ Cannot delete non-custom category:', categoryToDelete.name);
      return;
    }
    
    console.log('✅ Category is custom, proceeding with deletion:', categoryToDelete.name);
    
    const updatedCategories = categories.filter(category => category.id !== id);
    const updatedItems = items.filter(item => item.category !== id);
    const updatedItemNumbers = itemNumbers.filter(itemNumber => itemNumber.category !== id);
    
    console.log('📊 Categories before deletion:', categories.length);
    console.log('📊 Categories after deletion:', updatedCategories.length);
    console.log('📊 Items removed:', items.length - updatedItems.length);
    console.log('📊 Item numbers removed:', itemNumbers.length - updatedItemNumbers.length);
    
    setCategories(updatedCategories);
    setItems(updatedItems);
    setItemNumbers(updatedItemNumbers);
    
    try {
      const currentTime = new Date();
      await AsyncStorage.multiSet([
        [STORAGE_KEYS.CATEGORIES, JSON.stringify(updatedCategories)],
        [STORAGE_KEYS.ITEMS, JSON.stringify(updatedItems)],
        [STORAGE_KEYS.ITEM_NUMBERS, JSON.stringify(updatedItemNumbers)],
        [STORAGE_KEYS.LAST_SAVED, currentTime.toISOString()],
      ]);
      
      setLastSaved(currentTime);
      console.log('✅ Successfully deleted category and associated data:', categoryToDelete.name);
      
      forceRefresh();
      
    } catch (error) {
      console.error('❌ Error saving after category deletion:', error);
      setCategories(categories);
      setItems(items);
      setItemNumbers(itemNumbers);
      throw error;
    }
  };

  const toggleCategoryLock = (id: string) => {
    const updatedCategories = categories.map(category => 
      category.id === id 
        ? { ...category, isLocked: !category.isLocked, updatedAt: new Date() }
        : category
    );
    setCategories(updatedCategories);
    console.log('Toggled lock for category:', id);
  };

  const uploadCSV = async (csvData: string): Promise<CSVUploadResult> => {
    try {
      console.log('🔄 Starting Excel import...');
      console.log('📊 Available categories:', categories.map(cat => `${cat.name} (${cat.id})`));
      console.log('📊 Current item count before import:', itemNumbers.length);
      
      if (!csvData || csvData.trim().length === 0) {
        console.error('❌ CSV data is empty or null');
        return {
          success: false,
          message: 'File is empty or could not be read',
          processedCount: 0,
          errorCount: 1,
          errors: ['File contains no data or could not be read']
        };
      }
      
      const lines = csvData.split('\n').filter(line => line.trim());
      if (lines.length === 0) {
        return {
          success: false,
          message: 'File is empty',
          processedCount: 0,
          errorCount: 1,
          errors: ['File contains no data']
        };
      }

      console.log('📋 Total lines in file:', lines.length);
      console.log('📋 First line (headers):', lines[0]);

      const headers = lines[0].split(',').map(h => h.trim().replace(/['"]/g, ''));
      console.log('📋 Parsed headers:', headers);
      
      const DEFAULT_HEADERS = {
        PRODUCT_NAME: 'ProductName',
        ITEM_NUMBER: 'itemNumber', 
        FLOOR_COUNT: 'FloorCount',
        STORAGE_COUNT: 'StorageCount',
        CATEGORY: 'Category'
      };
      
      console.log('🎯 Looking for exact default headers:', DEFAULT_HEADERS);
      
      let productNameIndex = headers.findIndex(h => h === DEFAULT_HEADERS.PRODUCT_NAME);
      let itemNumberIndex = headers.findIndex(h => h === DEFAULT_HEADERS.ITEM_NUMBER);
      let floorCountIndex = headers.findIndex(h => h === DEFAULT_HEADERS.FLOOR_COUNT);
      let storageCountIndex = headers.findIndex(h => h === DEFAULT_HEADERS.STORAGE_COUNT);
      let categoryIndex = headers.findIndex(h => h === DEFAULT_HEADERS.CATEGORY);
      
      console.log('🎯 Exact header matches:', {
        ProductName: productNameIndex,
        itemNumber: itemNumberIndex,
        FloorCount: floorCountIndex,
        StorageCount: storageCountIndex,
        Category: categoryIndex
      });
      
      if (productNameIndex === -1) {
        productNameIndex = headers.findIndex(h => 
          h.toLowerCase().includes('product') && h.toLowerCase().includes('name') || 
          h.toLowerCase().includes('productname') || 
          h.toLowerCase().includes('name') ||
          h.toLowerCase().includes('product_name') ||
          h.toLowerCase().includes('description')
        );
        if (productNameIndex !== -1) {
          console.log('🔄 Flexible match for ProductName:', headers[productNameIndex]);
        }
      }
      
      if (itemNumberIndex === -1) {
        itemNumberIndex = headers.findIndex(h => 
          h.toLowerCase().includes('item') && h.toLowerCase().includes('number') || 
          h.toLowerCase().includes('itemnumber') || 
          h.toLowerCase().includes('product') && h.toLowerCase().includes('code') ||
          h.toLowerCase().includes('productcode') ||
          h.toLowerCase().includes('sku') ||
          h.toLowerCase() === 'item' ||
          h.toLowerCase() === 'code' ||
          h.toLowerCase().includes('part') && h.toLowerCase().includes('number') ||
          h.toLowerCase().includes('partnumber')
        );
        if (itemNumberIndex !== -1) {
          console.log('🔄 Flexible match for itemNumber:', headers[itemNumberIndex]);
        }
      }
      
      if (floorCountIndex === -1) {
        floorCountIndex = headers.findIndex(h => 
          h.toLowerCase().includes('floor') || 
          h.toLowerCase().includes('floorcount') ||
          h.toLowerCase().includes('floor_count') ||
          h.toLowerCase().includes('floor count')
        );
        if (floorCountIndex !== -1) {
          console.log('🔄 Flexible match for FloorCount:', headers[floorCountIndex]);
        }
      }
      
      if (storageCountIndex === -1) {
        storageCountIndex = headers.findIndex(h => 
          h.toLowerCase().includes('storage') || 
          h.toLowerCase().includes('storagecount') ||
          h.toLowerCase().includes('storage_count') ||
          h.toLowerCase().includes('storage count') ||
          h.toLowerCase().includes('warehouse') ||
          h.toLowerCase().includes('stock')
        );
        if (storageCountIndex !== -1) {
          console.log('🔄 Flexible match for StorageCount:', headers[storageCountIndex]);
        }
      }
      
      if (categoryIndex === -1) {
        categoryIndex = headers.findIndex(h => 
          h.toLowerCase().includes('category') || 
          h.toLowerCase().includes('type') ||
          h.toLowerCase().includes('group') ||
          h.toLowerCase().includes('section')
        );
        if (categoryIndex !== -1) {
          console.log('🔄 Flexible match for Category:', headers[categoryIndex]);
        }
      }

      console.log('📋 Final header indices:', {
        productName: productNameIndex,
        itemNumber: itemNumberIndex,
        floorCount: floorCountIndex,
        storageCount: storageCountIndex,
        category: categoryIndex
      });

      const missingHeaders = [];
      if (itemNumberIndex === -1) missingHeaders.push('itemNumber');
      if (floorCountIndex === -1) missingHeaders.push('FloorCount');
      if (storageCountIndex === -1) missingHeaders.push('StorageCount');
      if (categoryIndex === -1) missingHeaders.push('Category');
      
      if (missingHeaders.length > 0) {
        console.error('❌ Missing required headers:', missingHeaders);
        const expectedHeaders = `${DEFAULT_HEADERS.PRODUCT_NAME}, ${DEFAULT_HEADERS.ITEM_NUMBER}, ${DEFAULT_HEADERS.FLOOR_COUNT}, ${DEFAULT_HEADERS.STORAGE_COUNT}, ${DEFAULT_HEADERS.CATEGORY}`;
        return {
          success: false,
          message: `Missing required columns: ${missingHeaders.join(', ')}`,
          processedCount: 0,
          errorCount: 1,
          errors: [
            `Missing columns: ${missingHeaders.join(', ')}.`,
            `Expected default headers: ${expectedHeaders}`,
            `Found headers: ${headers.join(', ')}`
          ]
        };
      }

      let processedCount = 0;
      let errorCount = 0;
      let newItemsCount = 0;
      let updatedItemsCount = 0;
      const errors: string[] = [];
      const processedItems: ItemNumberEntry[] = [];

      for (let i = 1; i < lines.length; i++) {
        try {
          const line = lines[i].trim();
          if (!line) continue;
          
          const values = line.split(',').map(v => v.trim().replace(/^["']|["']$/g, ''));
          
          console.log(`📋 Processing row ${i + 1}:`, values);
          
          if (values.length < Math.max(itemNumberIndex, floorCountIndex, storageCountIndex, categoryIndex, productNameIndex) + 1) {
            errors.push(`Row ${i + 1}: Insufficient columns (expected ${headers.length}, got ${values.length})`);
            errorCount++;
            continue;
          }

          const productName = productNameIndex !== -1 ? values[productNameIndex]?.trim() : '';
          const itemNumber = values[itemNumberIndex]?.trim();
          const floorCountStr = values[floorCountIndex]?.trim();
          const storageCountStr = values[storageCountIndex]?.trim();
          const categoryStr = values[categoryIndex]?.trim().toLowerCase();

          if (!itemNumber) {
            errors.push(`Row ${i + 1}: Missing item number`);
            errorCount++;
            continue;
          }

          const floorCount = parseInt(floorCountStr) || 0;
          const storageCount = parseInt(storageCountStr) || 0;

          let matchedCategory: string | null = null;
          
          console.log(`🔍 Attempting to match category: "${categoryStr}"`);
          
          const directMatch = categories.find(cat => cat.id.toLowerCase() === categoryStr);
          if (directMatch) {
            matchedCategory = directMatch.id;
            console.log(`✅ Direct ID match: "${categoryStr}" -> "${matchedCategory}"`);
          } else {
            const nameMatch = categories.find(cat => 
              cat.name.toLowerCase() === categoryStr
            );
            
            if (nameMatch) {
              matchedCategory = nameMatch.id;
              console.log(`✅ Name match: "${categoryStr}" -> "${matchedCategory}"`);
            } else {
              const flexibleNameMatch = categories.find(cat => {
                const catName = cat.name.toLowerCase();
                const catId = cat.id.toLowerCase();
                
                const normalizedCatName = catName.replace(/[\s\-_]/g, '');
                const normalizedCatId = catId.replace(/[\s\-_]/g, '');
                const normalizedInput = categoryStr.replace(/[\s\-_]/g, '');
                
                return (
                  normalizedCatName === normalizedInput ||
                  normalizedCatId === normalizedInput ||
                  catName.replace(/\s+/g, '-') === categoryStr ||
                  catId.replace(/-/g, ' ') === categoryStr
                );
              });
              
              if (flexibleNameMatch) {
                matchedCategory = flexibleNameMatch.id;
                console.log(`✅ Flexible name match: "${categoryStr}" -> "${matchedCategory}"`);
              } else {
                const partialMatch = categories.find(cat => {
                  const catName = cat.name.toLowerCase();
                  const catId = cat.id.toLowerCase();
                  
                  return (
                    catName.includes(categoryStr) ||
                    categoryStr.includes(catName) ||
                    catId.includes(categoryStr) ||
                    categoryStr.includes(catId)
                  );
                });
                
                if (partialMatch) {
                  matchedCategory = partialMatch.id;
                  console.log(`✅ Partial match: "${categoryStr}" -> "${matchedCategory}"`);
                } else {
                  const smartMatch = categories.find(cat => {
                    const catName = cat.name.toLowerCase();
                    const catId = cat.id.toLowerCase();
                    
                    const variations = [
                      categoryStr.replace(/s$/, ''),
                      categoryStr + 's',
                      categoryStr.replace(/filter/g, '').trim(),
                      categoryStr.replace(/oil/g, '').trim(),
                      categoryStr.replace(/air/g, '').trim(),
                      categoryStr.replace(/cabin/g, '').trim(),
                    ];
                    
                    return variations.some(variation => 
                      catName.includes(variation) || 
                      catId.includes(variation) ||
                      variation.includes(catName) ||
                      variation.includes(catId)
                    );
                  });
                  
                  if (smartMatch) {
                    matchedCategory = smartMatch.id;
                    console.log(`✅ Smart match: "${categoryStr}" -> "${matchedCategory}"`);
                  }
                }
              }
            }
          }

          if (!matchedCategory) {
            const availableCategories = categories.map(cat => `"${cat.name}" (${cat.id})`).join(', ');
            errors.push(`Row ${i + 1}: Could not match category "${categoryStr}" to any available category. Available: ${availableCategories}`);
            errorCount++;
            continue;
          }

          console.log(`✅ Row ${i + 1}: Successfully matched category "${categoryStr}" to "${matchedCategory}"`);

          const newItemEntry: ItemNumberEntry = {
            id: 'import_' + Date.now().toString() + '_' + i + '_' + Math.random().toString(36).substr(2, 9),
            itemNumber,
            productName: productName || undefined,
            floorCount,
            storageCount,
            totalCount: floorCount + storageCount,
            category: matchedCategory as InventoryCategory,
          };

          processedItems.push(newItemEntry);
          processedCount++;
          
          console.log(`✅ Processed item: ${itemNumber} (${productName}) -> category: ${matchedCategory}`);

        } catch (error) {
          const errorMsg = `Row ${i + 1}: ${error instanceof Error ? error.message : 'Unknown error'}`;
          errors.push(errorMsg);
          errorCount++;
          console.error('❌ Row processing error:', errorMsg);
        }
      }

      if (processedItems.length > 0) {
        console.log('🔄 Applying immediate state updates...');
        
        const currentItemNumbers = [...itemNumbers];
        let updatedItemNumbers = [...currentItemNumbers];
        
        processedItems.forEach(newItem => {
          const existingIndex = updatedItemNumbers.findIndex(item => 
            item.itemNumber.toLowerCase() === newItem.itemNumber.toLowerCase()
          );
          
          if (existingIndex !== -1) {
            console.log(`🔄 Replacing duplicate: ${newItem.itemNumber} (was in ${updatedItemNumbers[existingIndex].category}, now in ${newItem.category})`);
            updatedItemNumbers[existingIndex] = newItem;
            updatedItemsCount++;
          } else {
            console.log(`➕ Adding new item: ${newItem.itemNumber} to category ${newItem.category}`);
            updatedItemNumbers.push(newItem);
            newItemsCount++;
          }
        });
        
        console.log('📊 Final item numbers count:', updatedItemNumbers.length);
        console.log('📊 Items by category:', 
          categories.map(cat => ({
            category: cat.name,
            count: updatedItemNumbers.filter(item => item.category === cat.id).length
          }))
        );
        
        console.log('🔄 Updating state immediately...');
        setItemNumbers(updatedItemNumbers);
        
        forceRefresh();
        
        setTimeout(() => {
          console.log('🔄 First delayed refresh after import');
          forceRefresh();
        }, 100);
        
        setTimeout(() => {
          console.log('🔄 Second delayed refresh after import');
          forceRefresh();
        }, 300);
        
        setTimeout(() => {
          console.log('🔄 Third delayed refresh after import');
          forceRefresh();
        }, 800);
        
        try {
          const currentTime = new Date();
          await AsyncStorage.multiSet([
            [STORAGE_KEYS.ITEM_NUMBERS, JSON.stringify(updatedItemNumbers)],
            [STORAGE_KEYS.LAST_SAVED, currentTime.toISOString()],
          ]);
          
          setLastSaved(currentTime);
          console.log('✅ Successfully saved imported data to storage');
          
          setTimeout(() => {
            console.log('🔄 Final refresh after successful save');
            forceRefresh();
          }, 1200);
          
        } catch (error) {
          console.error('❌ Error saving imported data:', error);
          setItemNumbers(currentItemNumbers);
          throw new Error(`Failed to save imported data: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
      }

      const resultMessage = processedCount > 0 
        ? `Successfully processed ${processedCount} items (${newItemsCount} new, ${updatedItemsCount} updated)${errorCount > 0 ? ` with ${errorCount} errors` : ''}`
        : `No items were processed${errorCount > 0 ? ` (${errorCount} errors)` : ''}`;

      console.log('✅ Import completed:', {
        processedCount,
        newItemsCount,
        updatedItemsCount,
        errorCount,
        finalItemCount: itemNumbers.length + newItemsCount,
        categoriesUsed: [...new Set(processedItems.map(item => item.category))].length
      });

      return {
        success: processedCount > 0,
        message: resultMessage,
        processedCount,
        errorCount,
        errors: errors.length > 0 ? errors : undefined
      };
    } catch (error) {
      console.error('❌ Excel import error:', error);
      return {
        success: false,
        message: 'Failed to process file',
        processedCount: 0,
        errorCount: 1,
        errors: [error instanceof Error ? error.message : 'Unknown error occurred']
      };
    }
  };

  const resetFloorCounts = async (): Promise<void> => {
    try {
      console.log('🔄 Starting floor count reset...');
      console.log(`📊 Current item numbers count: ${itemNumbers.length}`);
      
      if (itemNumbers.length === 0) {
        console.log('⚠️ No item numbers to reset floor counts for');
        return;
      }
      
      const updatedItemNumbers = itemNumbers.map(item => ({
        ...item,
        floorCount: 0,
        totalCount: 0 + item.storageCount,
      }));
      
      console.log(`📊 Resetting floor counts for ${updatedItemNumbers.length} items`);
      
      setItemNumbers(updatedItemNumbers);
      
      await manualSave(items, updatedItemNumbers, categories);
      
      console.log('✅ Successfully reset all floor counts to 0');
      
      forceRefresh();
      
      setTimeout(() => {
        console.log('🔄 Delayed refresh after floor count reset');
        forceRefresh();
      }, 500);
      
    } catch (error) {
      console.error('❌ Error resetting floor counts:', error);
      throw new Error(`Failed to reset floor counts: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };

  const resetStorageCounts = async (): Promise<void> => {
    try {
      console.log('🔄 Starting storage count reset...');
      console.log(`📊 Current item numbers count: ${itemNumbers.length}`);
      
      if (itemNumbers.length === 0) {
        console.log('⚠️ No item numbers to reset storage counts for');
        return;
      }
      
      const updatedItemNumbers = itemNumbers.map(item => ({
        ...item,
        storageCount: 0,
        totalCount: item.floorCount + 0,
      }));
      
      console.log(`📊 Resetting storage counts for ${updatedItemNumbers.length} items`);
      
      setItemNumbers(updatedItemNumbers);
      
      await manualSave(items, updatedItemNumbers, categories);
      
      console.log('✅ Successfully reset all storage counts to 0');
      
      forceRefresh();
      
      setTimeout(() => {
        console.log('🔄 Delayed refresh after storage count reset');
        forceRefresh();
      }, 500);
      
    } catch (error) {
      console.error('❌ Error resetting storage counts:', error);
      throw new Error(`Failed to reset storage counts: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };

  const resetItemNumbers = async (): Promise<void> => {
    try {
      console.log('🔄 Starting item numbers reset...');
      console.log(`📊 Deleting all ${itemNumbers.length} item numbers`);
      
      const emptyItemNumbers: ItemNumberEntry[] = [];
      
      setItemNumbers(emptyItemNumbers);
      
      await manualSave(items, emptyItemNumbers, categories);
      
      console.log('✅ Successfully deleted all item numbers');
      
      forceRefresh();
      
      setTimeout(() => {
        console.log('🔄 Delayed refresh after item numbers reset');
        forceRefresh();
      }, 500);
      
    } catch (error) {
      console.error('❌ Error resetting item numbers:', error);
      throw new Error(`Failed to reset item numbers: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };

  const value: InventoryContextType = {
    items,
    itemNumbers,
    categories,
    addItem,
    updateItem,
    deleteItem,
    getItemsByCategory,
    getAllItems,
    addItemNumber,
    updateItemNumber,
    deleteItemNumber,
    getItemNumbersByCategory,
    getAllItemNumbers,
    addCategory,
    updateCategory,
    deleteCategory,
    toggleCategoryLock,
    uploadCSV,
    resetFloorCounts,
    resetStorageCounts,
    resetItemNumbers,
    isAutoSaving,
    lastSaved,
    forceRefresh,
    markExportSnapshot,
    getAdjustedItems,
    lastExportDate,
  };

  return (
    <InventoryContext.Provider value={value}>
      {children}
    </InventoryContext.Provider>
  );
};

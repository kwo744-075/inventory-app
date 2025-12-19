
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Platform,
  ActivityIndicator,
  Alert,
  Modal,
} from 'react-native';
import { Stack } from 'expo-router';
import { GlassView } from 'expo-glass-effect';
import { colors } from '@/styles/commonStyles';
import { useInventory } from '@/contexts/InventoryContext';
import { IconSymbol } from '@/components/IconSymbol';
import { InventoryCategory } from '@/types/inventory';
import { exportAllDataWithCategoryTabs, exportCategoryToExcel } from '@/utils/excelExport';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystemLegacy from 'expo-file-system/legacy';
import * as XLSX from 'xlsx';
import { 
  fetchInventorySetupConfig,
  saveInventorySetupConfig,
  bulkUpsertInventoryItems,
  fetchInventoryItems,
  saveCategoryMapping,
  findCategoryFromMapping,
  DEFAULT_COLUMN_MAPPING,
  ColumnMapping,
} from '@/services/supabaseInventoryHelpers';
import { ItemNumberEntry } from '@/types/inventory';

interface UploadSummary {
  totalItems: number;
  categoryCounts: { [key: string]: number };
  timestamp: Date;
  uploaderId?: string;
  fileName?: string;
  newItems: number;
  updatedItems: number;
  skippedItems: number;
  errors: string[];
}

interface ParsedItem {
  item_number: string;
  product_name?: string;
  floor_count: number;
  storage_count: number;
  category: string;
  count_by?: string;
  per_unit_cost?: number;
}

const DEFAULT_CSV_URL = 'https://alhlyobxuzeezrjhsvly.supabase.co/storage/v1/object/sign/master-inventory-list/InventoryList_Store-531_12.18.25_05-15-PM.csv?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV8zYzRjZmRlNC0yNmYzLTRlNjQtODRlOC0zMjFmMDlhYmE1ZDEiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJtYXN0ZXItaW52ZW50b3J5LWxpc3QvSW52ZW50b3J5TGlzdF9TdG9yZS01MzFfMTIuMTguMjVfMDUtMTUtUE0uY3N2IiwiaWF0IjoxNzY2MTAwMjgwLCJleHAiOjE4NTI1MDAyODB9.ypRzLLdKfSpiqt46cMl50IlfTKbY02OUoGwEibmkDac';

const SHOP_ID = 'default-shop';

/**
 * Auto-mapper function that intelligently maps CSV columns to expected fields
 * Handles variations in column names (case-insensitive, spaces, underscores, etc.)
 */
const autoMapColumns = (headers: string[]): ColumnMapping | null => {
  console.log('🤖 Auto-mapping columns from headers:', headers);
  
  const normalizeHeader = (header: string): string => {
    return header
      .toLowerCase()
      .replace(/[_\s-]+/g, '')
      .replace(/[^a-z0-9]/g, '');
  };

  const findBestMatch = (targetVariations: string[]): string | null => {
    const normalizedTargets = targetVariations.map(t => normalizeHeader(t));
    
    for (const header of headers) {
      const normalizedHeader = normalizeHeader(header);
      
      // Exact match after normalization
      if (normalizedTargets.includes(normalizedHeader)) {
        return header;
      }
      
      // Partial match (contains)
      for (let i = 0; i < normalizedTargets.length; i++) {
        if (normalizedHeader.includes(normalizedTargets[i]) || normalizedTargets[i].includes(normalizedHeader)) {
          return header;
        }
      }
    }
    
    return null;
  };

  const mapping: ColumnMapping = {
    category: findBestMatch(['category', 'cat', 'type', 'group']) || '',
    itemNumber: findBestMatch(['item number', 'itemnumber', 'item#', 'item', 'sku', 'partnumber', 'part number', 'part#']) || '',
    description: findBestMatch(['description', 'desc', 'product name', 'productname', 'name', 'product']) || '',
    countBy: findBestMatch(['count by', 'countby', 'unit', 'uom']) || '',
    perUnitCost: findBestMatch(['per unit cost', 'perunitcost', 'unit cost', 'unitcost', 'cost', 'price']) || '',
    count1: findBestMatch(['count 1', 'count1', 'count_1', 'qty1', 'quantity1', 'qty 1', 'quantity 1']) || '',
    count2: findBestMatch(['count 2', 'count2', 'count_2', 'qty2', 'quantity2', 'qty 2', 'quantity 2']) || '',
    count3: findBestMatch(['count 3', 'count3', 'count_3', 'qty3', 'quantity3', 'qty 3', 'quantity 3']) || '',
  };

  console.log('🎯 Auto-mapped columns:', mapping);

  // Validate required fields
  if (!mapping.category || !mapping.itemNumber) {
    console.warn('⚠️ Auto-mapping failed: Missing required fields (category or item number)');
    return null;
  }

  return mapping;
};

/**
 * Export Screen Component
 * Handles Excel/CSV import/export with automatic column mapping and Supabase integration
 */
export default function ExportScreen() {
  const { 
    categories, 
    getAllItemNumbers, 
    forceRefresh
  } = useInventory();
  const [isLoading, setIsLoading] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<'idle' | 'uploading' | 'complete'>('idle');
  const [showSummaryModal, setShowSummaryModal] = useState(false);
  const [uploadSummary, setUploadSummary] = useState<UploadSummary | null>(null);
  const [lastExportDate, setLastExportDate] = useState<Date | null>(null);
  const [columnMapping, setColumnMapping] = useState<ColumnMapping>(DEFAULT_COLUMN_MAPPING);
  const [isSetupComplete, setIsSetupComplete] = useState(false);
  const [setupConfig, setSetupConfig] = useState<any>(null);
  const [hasCheckedSetup, setHasCheckedSetup] = useState(false);

  /**
   * Check setup configuration from Supabase on mount (non-blocking)
   */
  useEffect(() => {
    checkSetupConfig();
  }, []);

  /**
   * Check the setup configuration from Supabase (non-blocking)
   */
  const checkSetupConfig = async () => {
    try {
      console.log('📥 Checking setup configuration from Supabase...');
      const config = await fetchInventorySetupConfig(SHOP_ID);
      
      if (config) {
        console.log('✅ Setup configuration found:', config);
        setSetupConfig(config);
        setIsSetupComplete(config.is_setup_complete);
        setColumnMapping(config.column_mapping || DEFAULT_COLUMN_MAPPING);
      } else {
        console.log('ℹ️ No setup configuration found');
      }
      setHasCheckedSetup(true);
    } catch (error) {
      console.error('❌ Error checking setup config:', error);
      setHasCheckedSetup(true);
    }
  };

  /**
   * Load inventory from Supabase (true source)
   */
  const loadInventoryFromSupabase = async () => {
    try {
      console.log('📥 Loading inventory from Supabase...');
      const items = await fetchInventoryItems(SHOP_ID);
      console.log(`✅ Loaded ${items.length} items from Supabase`);
      forceRefresh();
    } catch (error) {
      console.error('❌ Error loading inventory from Supabase:', error);
    }
  };

  /**
   * Load default CSV from Supabase storage (only during initial setup)
   */
  const loadDefaultCSV = async () => {
    try {
      console.log('📥 Loading default CSV from Supabase storage...');
      setIsLoading(true);

      const response = await fetch(DEFAULT_CSV_URL);
      if (!response.ok) {
        throw new Error('Failed to fetch default CSV');
      }

      const csvText = await response.text();
      console.log('✅ Default CSV loaded successfully');

      await processCSVData(csvText, 'default_inventory.csv', true);
    } catch (error) {
      console.error('❌ Error loading default CSV:', error);
      Alert.alert(
        'Setup Required',
        'Could not load default inventory. Please import your own CSV file to set up the inventory system.',
        [{ text: 'OK' }]
      );
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Export all data to Excel with category tabs
   */
  const handleExportAll = async () => {
    setIsExporting(true);
    try {
      console.log('🚀 Starting Export All from Supabase...');
      
      const allItemNumbers = await fetchInventoryItems(SHOP_ID);
      
      if (allItemNumbers.length === 0) {
        Alert.alert('⚠️ No Data', 'There are no items to export. Please add items first.');
        return;
      }
      
      console.log(`📊 Exporting ${allItemNumbers.length} items`);
      
      const success = await exportAllDataWithCategoryTabs(allItemNumbers, categories, []);
      
      if (success) {
        setLastExportDate(new Date());
        
        Alert.alert(
          '✅ Export Complete',
          `Successfully exported ${allItemNumbers.length} items across ${categories.length} categories.`,
          [{ text: 'OK' }]
        );
      }
    } catch (error) {
      console.error('❌ Export all error:', error);
      Alert.alert(
        '❌ Export Error',
        `Failed to export data: ${error instanceof Error ? error.message : 'Unknown error'}`,
        [{ text: 'OK' }]
      );
    } finally {
      setIsExporting(false);
    }
  };

  /**
   * Export a single category to Excel
   */
  const handleExportCategory = async (categoryId: string) => {
    setIsExporting(true);
    try {
      const category = categories.find(cat => cat.id === categoryId);
      if (!category) {
        Alert.alert('Error', 'Category not found');
        return;
      }

      const allItemNumbers = await fetchInventoryItems(SHOP_ID);
      const categoryItems = allItemNumbers.filter(item => item.category === categoryId);
      
      if (categoryItems.length === 0) {
        Alert.alert('⚠️ No Data', `There are no items in ${category.name} to export.`);
        return;
      }
      
      const success = await exportCategoryToExcel(category.name, categoryItems, []);
      
      if (success) {
        Alert.alert(
          '✅ Export Complete',
          `Successfully exported ${categoryItems.length} items from ${category.name}.`,
          [{ text: 'OK' }]
        );
      }
    } catch (error) {
      console.error('❌ Export category error:', error);
      Alert.alert(
        '❌ Export Error',
        `Failed to export category: ${error instanceof Error ? error.message : 'Unknown error'}`,
        [{ text: 'OK' }]
      );
    } finally {
      setIsExporting(false);
    }
  };

  /**
   * Process CSV data with automatic column mapping
   */
  const processCSVData = async (csvText: string, fileName: string, isDefaultLoad: boolean = false) => {
    try {
      const lines = csvText.split('\n').filter(line => line.trim());
      if (lines.length < 2) {
        if (!isDefaultLoad) {
          Alert.alert('❌ Error', 'File must contain headers and at least one data row');
        }
        return;
      }

      const headers = lines[0].split(',').map(h => h.trim().replace(/['"]/g, ''));
      console.log('📋 CSV Headers found:', headers);

      let mapping: ColumnMapping | null = null;

      // Check if we have saved column mapping from previous setup
      if (isSetupComplete && setupConfig?.column_mapping) {
        console.log('✅ Using saved column mapping from setup config');
        mapping = setupConfig.column_mapping;
      } else {
        // Use auto-mapper
        console.log('🤖 Attempting automatic column mapping...');
        mapping = autoMapColumns(headers);
        
        if (!mapping) {
          Alert.alert(
            '❌ Auto-Mapping Failed',
            'Could not automatically map columns. Please ensure your file has columns for:\n\n' +
            '- Category (or similar)\n' +
            '- Item Number (or SKU, Part Number)\n' +
            '- Description (optional)\n' +
            '- Count columns (optional)\n\n' +
            'Column names are flexible and case-insensitive.',
            [{ text: 'OK' }]
          );
          setIsLoading(false);
          return;
        }
        
        console.log('✅ Auto-mapping successful!');
      }

      await processMappedData({ headers, lines, fileName }, mapping);
    } catch (error) {
      console.error('❌ CSV processing error:', error);
      if (!isDefaultLoad) {
        Alert.alert('❌ Error', 'Failed to process CSV file');
      }
      setIsLoading(false);
    }
  };

  /**
   * Process mapped data and import to Supabase
   */
  const processMappedData = async (
    fileData: { headers: string[]; lines: string[]; fileName: string },
    mapping: ColumnMapping
  ) => {
    try {
      setIsLoading(true);
      setUploadStatus('uploading');

      const { headers, lines, fileName } = fileData;

      // Find column indices based on mapping
      const categoryIndex = headers.findIndex(h => h === mapping.category);
      const itemNumberIndex = headers.findIndex(h => h === mapping.itemNumber);
      const descriptionIndex = mapping.description ? headers.findIndex(h => h === mapping.description) : -1;
      const count1Index = mapping.count1 ? headers.findIndex(h => h === mapping.count1) : -1;
      const count2Index = mapping.count2 ? headers.findIndex(h => h === mapping.count2) : -1;
      const count3Index = mapping.count3 ? headers.findIndex(h => h === mapping.count3) : -1;

      console.log('📋 Column indices:', {
        category: categoryIndex,
        itemNumber: itemNumberIndex,
        description: descriptionIndex,
        count1: count1Index,
        count2: count2Index,
        count3: count3Index,
      });

      // Validate required columns
      if (itemNumberIndex === -1 || categoryIndex === -1) {
        Alert.alert('❌ Error', 'Required columns not found: Item Number and Category are mandatory');
        setUploadStatus('idle');
        setIsLoading(false);
        return;
      }

      const parsedItems: ParsedItem[] = [];
      const errors: string[] = [];
      const categoryMappingsToSave: Array<{ csvCategoryName: string; appCategoryId: string }> = [];

      // Parse data rows
      for (let i = 1; i < lines.length; i++) {
        try {
          const line = lines[i].trim();
          if (!line) continue;

          const values = line.split(',').map(v => v.trim().replace(/^["']|["']$/g, ''));

          const itemNumber = values[itemNumberIndex]?.trim();
          if (!itemNumber) {
            errors.push(`Row ${i + 1}: Missing item number`);
            continue;
          }

          const categoryStr = values[categoryIndex]?.trim().toLowerCase();
          const description = descriptionIndex !== -1 ? values[descriptionIndex]?.trim() : '';
          
          // Calculate counts - sum count1, count2, count3 for floor count
          const count1 = count1Index !== -1 ? (parseInt(values[count1Index]?.trim() || '0') || 0) : 0;
          const count2 = count2Index !== -1 ? (parseInt(values[count2Index]?.trim() || '0') || 0) : 0;
          const count3 = count3Index !== -1 ? (parseInt(values[count3Index]?.trim() || '0') || 0) : 0;
          
          const floorCount = count1 + count2 + count3;
          const storageCount = 0;

          // Try to find category from saved mappings first
          let matchedCategoryId = await findCategoryFromMapping(SHOP_ID, categoryStr);

          if (!matchedCategoryId) {
            // Match category using flexible matching
            const matchedCategory = categories.find(cat => {
              const catName = cat.name.toLowerCase();
              const catId = cat.id.toLowerCase();
              const normalized = categoryStr.replace(/[\s_-]/g, '');
              const catNameNorm = catName.replace(/[\s_-]/g, '');
              const catIdNorm = catId.replace(/[\s_-]/g, '');
              
              return (
                catName === categoryStr ||
                catId === categoryStr ||
                catNameNorm === normalized ||
                catIdNorm === normalized ||
                catName.includes(categoryStr) ||
                categoryStr.includes(catName)
              );
            });

            if (!matchedCategory) {
              errors.push(`Row ${i + 1}: Could not match category "${categoryStr}"`);
              continue;
            }

            matchedCategoryId = matchedCategory.id;
            
            // Save this mapping for future imports
            categoryMappingsToSave.push({
              csvCategoryName: categoryStr,
              appCategoryId: matchedCategoryId,
            });
          }

          parsedItems.push({
            item_number: itemNumber,
            product_name: description,
            floor_count: floorCount,
            storage_count: storageCount,
            category: matchedCategoryId,
          });

        } catch (error) {
          errors.push(`Row ${i + 1}: ${error instanceof Error ? error.message : 'Parse error'}`);
        }
      }

      console.log(`📊 Parsed ${parsedItems.length} items with ${errors.length} errors`);

      if (parsedItems.length === 0) {
        Alert.alert(
          '❌ No Valid Data',
          `Could not parse any valid items from the file.\n\n${errors.slice(0, 3).join('\n')}`,
          [{ text: 'OK' }]
        );
        setUploadStatus('idle');
        setIsLoading(false);
        return;
      }

      // Prepare items for upsert
      const itemsToUpsert: ItemNumberEntry[] = parsedItems.map((item, index) => ({
        id: `import_${Date.now()}_${index}_${Math.random().toString(36).substr(2, 9)}`,
        itemNumber: item.item_number,
        productName: item.product_name,
        floorCount: item.floor_count,
        storageCount: item.storage_count,
        totalCount: item.floor_count + item.storage_count,
        category: item.category as InventoryCategory,
      }));

      // Bulk upsert to Supabase
      const upsertedCount = await bulkUpsertInventoryItems(SHOP_ID, itemsToUpsert);

      // Save category mappings
      if (categoryMappingsToSave.length > 0) {
        console.log(`💾 Saving ${categoryMappingsToSave.length} category mappings...`);
        for (const mappingItem of categoryMappingsToSave) {
          await saveCategoryMapping(SHOP_ID, mappingItem.csvCategoryName, mappingItem.appCategoryId);
        }
      }

      // Save setup configuration (marks setup as complete)
      await saveInventorySetupConfig(SHOP_ID, mapping, true, DEFAULT_CSV_URL);
      setIsSetupComplete(true);
      setColumnMapping(mapping);

      // Calculate category counts
      const allItemsAfterImport = await fetchInventoryItems(SHOP_ID);
      const categoryCounts: { [key: string]: number } = {};
      categories.forEach(cat => {
        const count = allItemsAfterImport.filter(item => item.category === cat.id).length;
        categoryCounts[cat.name] = count;
      });

      // Create summary
      const summary: UploadSummary = {
        totalItems: parsedItems.length,
        categoryCounts,
        timestamp: new Date(),
        fileName,
        newItems: upsertedCount,
        updatedItems: 0,
        skippedItems: errors.length,
        errors: errors.slice(0, 10),
      };

      setUploadSummary(summary);
      setUploadStatus('complete');
      setShowSummaryModal(true);

      // Refresh local state
      forceRefresh();
      setTimeout(() => forceRefresh(), 300);
      setTimeout(() => forceRefresh(), 800);

      console.log('✅ Import complete! Setup is now saved in Supabase.');

    } catch (error) {
      console.error('❌ Import error:', error);
      Alert.alert(
        '❌ Import Failed',
        `Import failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
        [{ text: 'OK' }]
      );
      setUploadStatus('idle');
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Handle file selection for import
   */
  const handleImportExcel = async () => {
    try {
      setIsLoading(true);
      console.log('🚀 Starting file import...');

      const result = await DocumentPicker.getDocumentAsync({
        type: [
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'application/vnd.ms-excel',
          'text/csv'
        ],
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        console.log('📂 User cancelled file selection');
        setIsLoading(false);
        return;
      }

      const file = result.assets[0];
      console.log('📂 Selected file:', file.name);

      if (!file.uri) {
        Alert.alert('❌ Error', 'Invalid file selected');
        setIsLoading(false);
        return;
      }

      // Read file
      let fileContent: string;
      
      try {
        if (Platform.OS === 'web') {
          const response = await fetch(file.uri);
          const blob = await response.blob();
          const arrayBuffer = await blob.arrayBuffer();
          const uint8Array = new Uint8Array(arrayBuffer);
          fileContent = btoa(String.fromCharCode(...uint8Array));
        } else {
          fileContent = await FileSystemLegacy.readAsStringAsync(file.uri, {
            encoding: FileSystemLegacy.EncodingType.Base64,
          });
        }
      } catch (readError) {
        console.error('❌ File read error:', readError);
        Alert.alert('❌ Error', 'Failed to read file. Please try again.');
        setIsLoading(false);
        return;
      }

      // Parse Excel/CSV
      let csvText: string;
      
      if (file.name.toLowerCase().endsWith('.csv')) {
        // Direct CSV
        csvText = Platform.OS === 'web' 
          ? await (await fetch(file.uri)).text()
          : await FileSystemLegacy.readAsStringAsync(file.uri, {
              encoding: FileSystemLegacy.EncodingType.UTF8,
            });
      } else {
        // Excel file
        const workbook = XLSX.read(fileContent, { type: 'base64' });
        if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
          Alert.alert('❌ Error', 'No sheets found in Excel file');
          setIsLoading(false);
          return;
        }
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        csvText = XLSX.utils.sheet_to_csv(worksheet);
      }

      await processCSVData(csvText, file.name);

    } catch (error) {
      console.error('❌ Import error:', error);
      Alert.alert('❌ Error', 'Failed to import file');
      setIsLoading(false);
    }
  };

  const renderCategorySummary = (category: any) => {
    const allItemNumbers = getAllItemNumbers();
    const categoryItems = allItemNumbers.filter(item => item.category === category.id);
    const totalCount = categoryItems.reduce((sum, item) => sum + item.totalCount, 0);

    return (
      <GlassView
        key={category.id}
        style={[styles.categoryCard, Platform.OS !== 'ios' && { backgroundColor: colors.card }]}
        glassEffectStyle="regular"
      >
        <View style={styles.categoryHeader}>
          <View style={[styles.categoryIcon, { backgroundColor: category.color }]}>
            <IconSymbol name={category.icon} color="white" size={16} />
          </View>
          <View style={styles.categoryInfo}>
            <Text style={[styles.categoryName, { color: colors.text }]}>
              {category.name}
            </Text>
            <Text style={[styles.categoryStats, { color: colors.textSecondary }]}>
              {categoryItems.length} items • {totalCount} total
            </Text>
          </View>
        </View>
        <Pressable
          style={[styles.exportButton, { backgroundColor: category.color }]}
          onPress={() => handleExportCategory(category.id)}
          disabled={isExporting}
        >
          {isExporting ? (
            <ActivityIndicator color="white" size="small" />
          ) : (
            <>
              <IconSymbol name="square.and.arrow.up" color="white" size={12} />
              <Text style={styles.exportButtonText}>Export</Text>
            </>
          )}
        </Pressable>
      </GlassView>
    );
  };

  const allItemNumbers = getAllItemNumbers();

  const getButtonText = () => {
    if (uploadStatus === 'uploading') return 'Uploading...';
    if (uploadStatus === 'complete') return 'Upload Complete!';
    if (isSetupComplete) return 'Import Additional Items';
    return 'Import CSV/Excel File (Setup)';
  };

  const getButtonColor = () => {
    if (uploadStatus === 'complete') return '#34C759';
    return colors.accent;
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Import & Export',
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.text,
        }}
      />
      
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <ScrollView
          contentContainerStyle={styles.scrollContainer}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.text }]}>
              Import & Export
            </Text>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
              {isSetupComplete 
                ? 'Your inventory is set up and synced with Supabase'
                : 'Set up your inventory by importing a CSV/Excel file'}
            </Text>
            {isSetupComplete && (
              <View style={[styles.setupBadge, { backgroundColor: '#34C759' }]}>
                <IconSymbol name="checkmark.circle.fill" size={14} color="white" />
                <Text style={styles.setupBadgeText}>Setup Complete</Text>
              </View>
            )}
          </View>

          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              📥 Import from CSV/Excel
            </Text>
            
            <Pressable
              style={styles.actionButtonPressable}
              onPress={handleImportExcel}
              disabled={isLoading}
            >
              <GlassView
                style={[
                  styles.actionButton, 
                  styles.importButton, 
                  Platform.OS !== 'ios' && { backgroundColor: getButtonColor() }
                ]}
                glassEffectStyle="regular"
              >
                <IconSymbol 
                  name={uploadStatus === 'complete' ? 'checkmark.circle.fill' : 'square.and.arrow.down'} 
                  color="white" 
                  size={18} 
                />
                <View style={styles.actionButtonContent}>
                  <Text style={styles.actionButtonTitle}>
                    {getButtonText()}
                  </Text>
                  <Text style={styles.actionButtonSubtitle}>
                    {uploadStatus === 'uploading' 
                      ? 'Processing your file with auto-mapper...' 
                      : uploadStatus === 'complete'
                      ? 'Data successfully saved to Supabase'
                      : isSetupComplete
                      ? 'Import more items using automatic column detection'
                      : 'Upload CSV/Excel - columns will be auto-detected'}
                  </Text>
                </View>
                {isLoading && <ActivityIndicator color="white" size="small" />}
              </GlassView>
            </Pressable>

            <View style={styles.instructionsContainer}>
              <Text style={[styles.instructionsTitle, { color: colors.text }]}>
                🤖 Automatic Column Detection
              </Text>
              <Text style={[styles.instructionText, { color: colors.textSecondary }]}>
                The system will automatically detect and map your columns. Supported variations include:
              </Text>
              <Text style={[styles.instructionText, { color: colors.textSecondary }]}>
                - <Text style={{ fontWeight: '700' }}>Category</Text> - cat, type, group
              </Text>
              <Text style={[styles.instructionText, { color: colors.textSecondary }]}>
                - <Text style={{ fontWeight: '700' }}>Item Number</Text> - item#, SKU, part number, part#
              </Text>
              <Text style={[styles.instructionText, { color: colors.textSecondary }]}>
                - <Text style={{ fontWeight: '700' }}>Description</Text> - desc, product name, name
              </Text>
              <Text style={[styles.instructionText, { color: colors.textSecondary }]}>
                - <Text style={{ fontWeight: '700' }}>Count columns</Text> - count1, qty1, quantity1, etc.
              </Text>
              <Text style={[styles.instructionText, { color: colors.textSecondary, marginTop: 8, fontStyle: 'italic' }]}>
                💡 Column names are case-insensitive and flexible. Mapping is saved automatically after first import.
              </Text>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              📤 Export Options
            </Text>
            
            <Pressable
              style={styles.actionButtonPressable}
              onPress={handleExportAll}
              disabled={isExporting}
            >
              <GlassView
                style={[styles.actionButton, styles.primaryButton, Platform.OS !== 'ios' && { backgroundColor: colors.primary }]}
                glassEffectStyle="regular"
              >
                <IconSymbol name="square.and.arrow.up" color="white" size={18} />
                <View style={styles.actionButtonContent}>
                  <Text style={styles.actionButtonTitle}>Export All → Excel</Text>
                  <Text style={styles.actionButtonSubtitle}>
                    {allItemNumbers.length} items • {categories.length} categories
                  </Text>
                </View>
                {isExporting && <ActivityIndicator color="white" size="small" />}
              </GlassView>
            </Pressable>
          </View>

          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Export by Category
            </Text>
            <View style={styles.categoriesGrid}>
              {categories.map(renderCategorySummary)}
            </View>
          </View>
        </ScrollView>
      </View>

      {/* Upload Summary Modal */}
      <Modal
        visible={showSummaryModal}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setShowSummaryModal(false);
          setUploadStatus('idle');
        }}
      >
        <View style={styles.modalOverlay}>
          <GlassView
            style={[styles.modalContent, Platform.OS !== 'ios' && { backgroundColor: colors.card }]}
            glassEffectStyle="regular"
          >
            <View style={[styles.modalHeader, { backgroundColor: colors.primary }]}>
              <IconSymbol name="checkmark.circle.fill" size={36} color="white" />
              <Text style={styles.modalTitle}>
                {isSetupComplete ? 'Import Complete!' : 'Setup Complete!'}
              </Text>
            </View>

            <View style={styles.modalBody}>
              <View style={styles.summaryRow}>
                <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>
                  ✅ Total Items Processed:
                </Text>
                <Text style={[styles.summaryValue, { color: colors.text }]}>
                  {uploadSummary?.totalItems || 0}
                </Text>
              </View>

              <View style={styles.summaryRow}>
                <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>
                  🆕 New Items:
                </Text>
                <Text style={[styles.summaryValue, { color: '#34C759' }]}>
                  {uploadSummary?.newItems || 0}
                </Text>
              </View>

              {(uploadSummary?.skippedItems || 0) > 0 && (
                <View style={styles.summaryRow}>
                  <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>
                    ⚠️ Skipped/Errors:
                  </Text>
                  <Text style={[styles.summaryValue, { color: '#FF9500' }]}>
                    {uploadSummary?.skippedItems || 0}
                  </Text>
                </View>
              )}

              <View style={styles.divider} />

              <Text style={[styles.categoryBreakdownTitle, { color: colors.text }]}>
                🗂 Items per Category:
              </Text>
              {uploadSummary && Object.entries(uploadSummary.categoryCounts).map(([category, count]) => (
                <View key={category} style={styles.categoryBreakdownRow}>
                  <Text style={[styles.categoryBreakdownLabel, { color: colors.textSecondary }]}>
                    {category}:
                  </Text>
                  <Text style={[styles.categoryBreakdownValue, { color: colors.text }]}>
                    {count} items
                  </Text>
                </View>
              ))}

              {uploadSummary && uploadSummary.errors.length > 0 && (
                <>
                  <View style={styles.divider} />
                  <Text style={[styles.categoryBreakdownTitle, { color: '#FF3B30' }]}>
                    ⚠️ Errors:
                  </Text>
                  {uploadSummary.errors.map((error, index) => (
                    <Text key={index} style={[styles.errorText, { color: colors.textSecondary }]}>
                      • {error}
                    </Text>
                  ))}
                </>
              )}

              <View style={styles.divider} />
              <Text style={[styles.setupCompleteText, { color: colors.text }]}>
                🤖 Columns were automatically detected and mapped. This mapping has been saved for future imports!
              </Text>
            </View>

            <Pressable
              style={[styles.modalButton, { backgroundColor: colors.primary }]}
              onPress={() => {
                setShowSummaryModal(false);
                setUploadStatus('idle');
              }}
            >
              <Text style={styles.modalButtonText}>Done</Text>
            </Pressable>
          </GlassView>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContainer: {
    padding: 16,
    paddingBottom: 100,
  },
  header: {
    marginBottom: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 18,
    marginBottom: 8,
  },
  setupBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    gap: 5,
    marginTop: 8,
  },
  setupBadgeText: {
    color: 'white',
    fontSize: 12,
    fontWeight: '600',
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 10,
  },
  actionButtonPressable: {
    marginBottom: 8,
  },
  actionButton: {
    borderRadius: 12,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  primaryButton: {
    backgroundColor: colors.primary,
  },
  importButton: {
    backgroundColor: colors.accent,
  },
  actionButtonContent: {
    flex: 1,
  },
  actionButtonTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: 'white',
    marginBottom: 2,
  },
  actionButtonSubtitle: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.8)',
  },
  categoriesGrid: {
    gap: 8,
  },
  categoryCard: {
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  categoryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  categoryIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  categoryInfo: {
    flex: 1,
  },
  categoryName: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 2,
  },
  categoryStats: {
    fontSize: 11,
  },
  exportButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
    gap: 3,
  },
  exportButtonText: {
    color: 'white',
    fontSize: 12,
    fontWeight: '600',
  },
  instructionsContainer: {
    marginTop: 10,
    padding: 12,
    backgroundColor: colors.cardSecondary,
    borderRadius: 10,
  },
  instructionsTitle: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
  },
  instructionText: {
    fontSize: 12,
    lineHeight: 16,
    marginBottom: 3,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 18,
    overflow: 'hidden',
  },
  modalHeader: {
    padding: 20,
    alignItems: 'center',
    gap: 10,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: 'white',
  },
  modalBody: {
    padding: 18,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  summaryLabel: {
    fontSize: 13,
    flex: 1,
  },
  summaryValue: {
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
    textAlign: 'right',
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 14,
  },
  categoryBreakdownTitle: {
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 10,
  },
  categoryBreakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  categoryBreakdownLabel: {
    fontSize: 13,
  },
  categoryBreakdownValue: {
    fontSize: 13,
    fontWeight: '600',
  },
  errorText: {
    fontSize: 11,
    marginBottom: 3,
    lineHeight: 14,
  },
  setupCompleteText: {
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
    fontWeight: '500',
  },
  modalButton: {
    margin: 18,
    marginTop: 0,
    padding: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  modalButtonText: {
    color: 'white',
    fontSize: 15,
    fontWeight: '600',
  },
});

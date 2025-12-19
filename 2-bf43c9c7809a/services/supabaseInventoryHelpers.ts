
import { supabase } from './supabase';
import { ItemNumberEntry, InventoryCategory } from '@/types/inventory';

/**
 * Supabase Inventory Helpers
 * Handles persistent inventory setup and column mapping configuration
 */

// ============================================
// INVENTORY SETUP CONFIG
// ============================================

export interface InventorySetupConfig {
  id: string;
  shop_id: string;
  is_setup_complete: boolean;
  column_mapping: ColumnMapping;
  default_csv_url?: string;
  last_import_date?: string;
  created_at: string;
  updated_at: string;
}

export interface ColumnMapping {
  category: string;
  itemNumber: string;
  description: string;
  countBy: string;
  perUnitCost: string;
  count1: string;
  count2: string;
  count3: string;
}

export const DEFAULT_COLUMN_MAPPING: ColumnMapping = {
  category: 'Category',
  itemNumber: 'Item Number',
  description: 'Description',
  countBy: 'Count by',
  perUnitCost: 'Per unit Cost',
  count1: 'count 1',
  count2: 'count 2',
  count3: 'count 3',
};

/**
 * Fetch inventory setup configuration for a shop
 */
export const fetchInventorySetupConfig = async (shopId: string): Promise<InventorySetupConfig | null> => {
  try {
    console.log('📥 Fetching inventory setup config for shop:', shopId);
    const { data, error } = await supabase
      .from('inventory_setup_config')
      .select('*')
      .eq('shop_id', shopId)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        // No config found
        console.log('ℹ️ No setup config found for shop');
        return null;
      }
      throw error;
    }

    console.log('✅ Fetched setup config');
    return data;
  } catch (error) {
    console.error('❌ Error fetching setup config:', error);
    return null;
  }
};

/**
 * Save or update inventory setup configuration
 */
export const saveInventorySetupConfig = async (
  shopId: string,
  columnMapping: ColumnMapping,
  isSetupComplete: boolean = true,
  defaultCsvUrl?: string
): Promise<InventorySetupConfig> => {
  try {
    console.log('💾 Saving inventory setup config for shop:', shopId);
    
    const configData = {
      shop_id: shopId,
      column_mapping: columnMapping,
      is_setup_complete: isSetupComplete,
      default_csv_url: defaultCsvUrl,
      last_import_date: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from('inventory_setup_config')
      .upsert(configData, { onConflict: 'shop_id' })
      .select()
      .single();

    if (error) throw error;

    console.log('✅ Successfully saved setup config');
    return data;
  } catch (error) {
    console.error('❌ Error saving setup config:', error);
    throw error;
  }
};

// ============================================
// INVENTORY ITEMS MASTER (TRUE SOURCE)
// ============================================

export interface InventoryItemMaster {
  id: string;
  shop_id: string;
  item_number: string;
  product_name?: string;
  category: string;
  floor_count: number;
  storage_count: number;
  total_count: number;
  per_unit_cost?: number;
  count_by?: string;
  metadata?: any;
  created_at: string;
  updated_at: string;
}

/**
 * Fetch all inventory items for a shop
 */
export const fetchInventoryItems = async (shopId: string): Promise<ItemNumberEntry[]> => {
  try {
    console.log('📥 Fetching inventory items for shop:', shopId);
    const { data, error } = await supabase
      .from('inventory_items_master')
      .select('*')
      .eq('shop_id', shopId)
      .order('created_at', { ascending: false });

    if (error) throw error;

    console.log(`✅ Fetched ${data?.length || 0} inventory items`);
    return (data || []).map(transformInventoryItemToLocal);
  } catch (error) {
    console.error('❌ Error fetching inventory items:', error);
    throw error;
  }
};

/**
 * Fetch inventory items by category
 */
export const fetchInventoryItemsByCategory = async (
  shopId: string,
  category: string
): Promise<ItemNumberEntry[]> => {
  try {
    console.log(`📥 Fetching inventory items for shop ${shopId}, category: ${category}`);
    const { data, error } = await supabase
      .from('inventory_items_master')
      .select('*')
      .eq('shop_id', shopId)
      .eq('category', category)
      .order('created_at', { ascending: false });

    if (error) throw error;

    console.log(`✅ Fetched ${data?.length || 0} items for ${category}`);
    return (data || []).map(transformInventoryItemToLocal);
  } catch (error) {
    console.error(`❌ Error fetching items for ${category}:`, error);
    throw error;
  }
};

/**
 * Bulk upsert inventory items
 */
export const bulkUpsertInventoryItems = async (
  shopId: string,
  items: ItemNumberEntry[]
): Promise<number> => {
  try {
    console.log(`💾 Bulk upserting ${items.length} inventory items for shop: ${shopId}`);
    
    const dataToUpsert = items.map(item => ({
      shop_id: shopId,
      item_number: item.itemNumber,
      product_name: item.productName,
      category: item.category,
      floor_count: item.floorCount,
      storage_count: item.storageCount,
      updated_at: new Date().toISOString(),
    }));

    const { data, error } = await supabase
      .from('inventory_items_master')
      .upsert(dataToUpsert, { onConflict: 'shop_id,item_number' })
      .select();

    if (error) throw error;

    console.log(`✅ Successfully upserted ${data?.length || 0} items`);
    return data?.length || 0;
  } catch (error) {
    console.error('❌ Error bulk upserting items:', error);
    throw error;
  }
};

/**
 * Update a single inventory item
 */
export const updateInventoryItem = async (
  shopId: string,
  itemNumber: string,
  updates: Partial<ItemNumberEntry>
): Promise<ItemNumberEntry> => {
  try {
    console.log('💾 Updating inventory item:', itemNumber);
    
    const dataToUpdate: any = {
      updated_at: new Date().toISOString(),
    };

    if (updates.productName !== undefined) dataToUpdate.product_name = updates.productName;
    if (updates.floorCount !== undefined) dataToUpdate.floor_count = updates.floorCount;
    if (updates.storageCount !== undefined) dataToUpdate.storage_count = updates.storageCount;
    if (updates.category !== undefined) dataToUpdate.category = updates.category;

    const { data, error } = await supabase
      .from('inventory_items_master')
      .update(dataToUpdate)
      .eq('shop_id', shopId)
      .eq('item_number', itemNumber)
      .select()
      .single();

    if (error) throw error;

    console.log('✅ Successfully updated item');
    return transformInventoryItemToLocal(data);
  } catch (error) {
    console.error('❌ Error updating item:', error);
    throw error;
  }
};

/**
 * Delete an inventory item
 */
export const deleteInventoryItem = async (shopId: string, itemNumber: string): Promise<void> => {
  try {
    console.log('🗑️ Deleting inventory item:', itemNumber);
    
    const { error } = await supabase
      .from('inventory_items_master')
      .delete()
      .eq('shop_id', shopId)
      .eq('item_number', itemNumber);

    if (error) throw error;

    console.log('✅ Successfully deleted item');
  } catch (error) {
    console.error('❌ Error deleting item:', error);
    throw error;
  }
};

// ============================================
// CATEGORY MAPPINGS
// ============================================

export interface CategoryMapping {
  id: string;
  shop_id: string;
  csv_category_name: string;
  app_category_id: string;
  created_at: string;
  updated_at: string;
}

/**
 * Fetch category mappings for a shop
 */
export const fetchCategoryMappings = async (shopId: string): Promise<CategoryMapping[]> => {
  try {
    console.log('📥 Fetching category mappings for shop:', shopId);
    const { data, error } = await supabase
      .from('inventory_category_mappings')
      .select('*')
      .eq('shop_id', shopId);

    if (error) throw error;

    console.log(`✅ Fetched ${data?.length || 0} category mappings`);
    return data || [];
  } catch (error) {
    console.error('❌ Error fetching category mappings:', error);
    throw error;
  }
};

/**
 * Save category mapping
 */
export const saveCategoryMapping = async (
  shopId: string,
  csvCategoryName: string,
  appCategoryId: string
): Promise<CategoryMapping> => {
  try {
    console.log(`💾 Saving category mapping: "${csvCategoryName}" -> "${appCategoryId}"`);
    
    const mappingData = {
      shop_id: shopId,
      csv_category_name: csvCategoryName,
      app_category_id: appCategoryId,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from('inventory_category_mappings')
      .upsert(mappingData, { onConflict: 'shop_id,csv_category_name' })
      .select()
      .single();

    if (error) throw error;

    console.log('✅ Successfully saved category mapping');
    return data;
  } catch (error) {
    console.error('❌ Error saving category mapping:', error);
    throw error;
  }
};

/**
 * Bulk save category mappings
 */
export const bulkSaveCategoryMappings = async (
  shopId: string,
  mappings: Array<{ csvCategoryName: string; appCategoryId: string }>
): Promise<number> => {
  try {
    console.log(`💾 Bulk saving ${mappings.length} category mappings for shop: ${shopId}`);
    
    const dataToUpsert = mappings.map(mapping => ({
      shop_id: shopId,
      csv_category_name: mapping.csvCategoryName,
      app_category_id: mapping.appCategoryId,
      updated_at: new Date().toISOString(),
    }));

    const { data, error } = await supabase
      .from('inventory_category_mappings')
      .upsert(dataToUpsert, { onConflict: 'shop_id,csv_category_name' })
      .select();

    if (error) throw error;

    console.log(`✅ Successfully saved ${data?.length || 0} category mappings`);
    return data?.length || 0;
  } catch (error) {
    console.error('❌ Error bulk saving category mappings:', error);
    throw error;
  }
};

/**
 * Find app category ID from CSV category name using saved mappings
 */
export const findCategoryFromMapping = async (
  shopId: string,
  csvCategoryName: string
): Promise<string | null> => {
  try {
    const { data, error } = await supabase
      .from('inventory_category_mappings')
      .select('app_category_id')
      .eq('shop_id', shopId)
      .eq('csv_category_name', csvCategoryName)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        return null;
      }
      throw error;
    }

    return data?.app_category_id || null;
  } catch (error) {
    console.error('❌ Error finding category mapping:', error);
    return null;
  }
};

// ============================================
// TRANSFORM FUNCTIONS
// ============================================

function transformInventoryItemToLocal(item: InventoryItemMaster): ItemNumberEntry {
  return {
    id: item.id,
    itemNumber: item.item_number,
    productName: item.product_name,
    floorCount: item.floor_count || 0,
    storageCount: item.storage_count || 0,
    totalCount: item.total_count || (item.floor_count + item.storage_count),
    category: item.category as InventoryCategory,
  };
}

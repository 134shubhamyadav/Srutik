"use client";
import { useState, useMemo } from "react";
import { Search, ChevronDown, Tag, X } from "lucide-react";
import {
  SHOP_CATEGORIES,
  getCategoryById,
  getCategoryLabel,
  getSubcategoryLabel,
  getShopCategoryCopy,
  searchShopSubcategories,
} from "@/lib/shopCategories";

export default function ShopCategoryPicker({
  category = "",
  subcategory = "",
  onChange,
  lang = "en",
  compact = false,
  required = false,
  showSearch = true,
  idPrefix = "shop-cat",
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const copy = getShopCategoryCopy(lang);
  const selectedCategory = useMemo(() => getCategoryById(category), [category]);

  const searchResults = useMemo(
    () => (showSearch ? searchShopSubcategories(searchQuery, lang, 6) : []),
    [searchQuery, lang, showSearch]
  );

  const handleCategoryChange = (nextCategoryId) => {
    const nextCat = getCategoryById(nextCategoryId);
    const defaultSub = nextCat?.subcategories?.[0]?.id || "";
    onChange?.({
      category: nextCategoryId,
      subcategory: defaultSub,
    });
  };

  const handleSubcategoryChange = (nextSubId) => {
    onChange?.({
      category,
      subcategory: nextSubId,
    });
  };

  const handleQuickPick = (item) => {
    onChange?.({
      category: item.categoryId,
      subcategory: item.subcategoryId,
    });
    setSearchQuery("");
  };

  const selectCls = compact
    ? "w-full min-h-[44px] appearance-none bg-[#F4F9FD] dark:bg-slate-700 border border-[#CBE2F5] dark:border-slate-600 rounded-xl py-2.5 pl-3 pr-9 text-xs font-semibold text-[#0A1F44] dark:text-white outline-none focus:border-[#1579E6] cursor-pointer"
    : "w-full min-h-[44px] appearance-none bg-white dark:bg-slate-700 border border-[#CBE2F5] dark:border-slate-600 rounded-xl py-3 pl-3.5 pr-9 text-sm font-semibold text-[#0A1F44] dark:text-white outline-none focus:border-[#1579E6] cursor-pointer";

  const labelCls = compact
    ? "block text-[10px] font-bold text-slate-500 mb-1"
    : "block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5";

  return (
    <div className={compact ? "space-y-2" : "space-y-2.5"}>
      {showSearch && !compact && (
        <div className="relative">
          <Search
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={copy.searchPh}
            className="w-full bg-[#F4F9FD] dark:bg-slate-800 border border-slate-200 dark:border-slate-600 rounded-xl py-2 pl-9 pr-8 text-xs font-medium text-slate-800 dark:text-white placeholder:text-slate-400 outline-none focus:border-[#1579E6]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X size={13} />
            </button>
          )}
          {searchQuery.trim() && (
            <div className="mt-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 rounded-xl shadow-sm divide-y divide-slate-100 dark:divide-slate-700 overflow-hidden max-h-52 overflow-y-auto">
              {searchResults.length === 0 ? (
                <p className="px-3 py-2.5 text-xs text-slate-500">{copy.noMatches}</p>
              ) : (
                searchResults.map((item) => (
                  <button
                    key={`${item.categoryId}:${item.subcategoryId}`}
                    type="button"
                    onClick={() => handleQuickPick(item)}
                    className="w-full px-3 py-2 text-left hover:bg-blue-50 dark:hover:bg-slate-700 flex items-center justify-between gap-2 cursor-pointer transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {item.subcategoryLabel}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        {item.categoryLabel}
                      </p>
                    </div>
                    <Tag size={12} className="text-[#1579E6] shrink-0" />
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}

      <div className={compact ? "grid grid-cols-1 sm:grid-cols-2 gap-2" : "grid grid-cols-1 gap-2.5"}>
        <div>
          <label htmlFor={`${idPrefix}-category`} className={labelCls}>
            {copy.categoryLabel}
          </label>
          <div className="relative">
            <select
              id={`${idPrefix}-category`}
              value={category}
              required={required}
              onChange={(e) => handleCategoryChange(e.target.value)}
              style={{ WebkitAppearance: "none", MozAppearance: "none", appearance: "none", backgroundImage: "none" }}
              className={selectCls}
            >
              <option value="">{copy.selectCategory}</option>
              {SHOP_CATEGORIES.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {getCategoryLabel(cat, lang)}
                </option>
              ))}
            </select>
            <ChevronDown
              size={compact ? 14 : 16}
              className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
          </div>
        </div>

        <div>
          <label htmlFor={`${idPrefix}-subcategory`} className={labelCls}>
            {copy.subcategoryLabel}
          </label>
          <div className="relative">
            <select
              id={`${idPrefix}-subcategory`}
              value={subcategory}
              required={required && Boolean(selectedCategory)}
              disabled={!selectedCategory}
              onChange={(e) => handleSubcategoryChange(e.target.value)}
              style={{ WebkitAppearance: "none", MozAppearance: "none", appearance: "none", backgroundImage: "none" }}
              className={`${selectCls} disabled:opacity-60 disabled:cursor-not-allowed`}
            >
              <option value="">
                {selectedCategory ? copy.selectSubcategory : copy.chooseCategoryFirst}
              </option>
              {selectedCategory?.subcategories.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {getSubcategoryLabel(sub, lang)}
                </option>
              ))}
            </select>
            <ChevronDown
              size={compact ? 14 : 16}
              className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

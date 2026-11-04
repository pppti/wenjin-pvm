import request from './request';

// ---- 认证 ----
export const login = (data: any) => request.post('/auth/login', data);
export const register = (data: any) => request.post('/auth/register', data);
export const getMe = () => request.get('/auth/me');

// ---- 汇总 ----
export const getOverview = (month: string) => request.get('/summary/overview', { params: { month } });
export const getExpenseBreakdown = (month: string) =>
  request.get('/summary/expense-breakdown', { params: { month } });
export const getPeriodSummary = (type: 'quarter' | 'year', year: number, quarter?: number) =>
  request.get('/summary/period-summary', { params: { type, year, quarter } });
export const getPlatformDetail = (id: number, month: string) =>
  request.get(`/summary/platform/${id}`, { params: { month } });
export const getTrend = (params: any) => request.get('/summary/trend', { params });
export const getProductProfit = (month: string) => request.get('/summary/products', { params: { month } });
export const getProductAdStatus = (month: string) =>
  request.get('/summary/product-ad-status', { params: { month } });
export const getProductFinancial = (month: string) =>
  request.get('/summary/product-financial', { params: { month } });
export const listReconciliations = (month: string) =>
  request.get('/summary/reconciliations', { params: { month } });
export const saveReconciliation = (platformId: number, month: string, data: any) =>
  request.put(`/summary/reconciliations/${platformId}`, data, { params: { month } });
export const removeReconciliation = (platformId: number, month: string) =>
  request.delete(`/summary/reconciliations/${platformId}`, { params: { month } });
export const getErpAudit = (month: string) =>
  request.get('/summary/erp-audit', { params: { month } });
export const getReconciliationBridge = (platformId: number, month: string) =>
  request.get(`/summary/reconciliation-bridge/${platformId}`, { params: { month } });
export const getReconciliationDiff = (platformId: number, month: string, all = false) =>
  request.get(`/summary/reconciliation-diff/${platformId}`, { params: { month, all } });
export const confirmReconciliationDiff = (platformId: number, month: string, data: any) =>
  request.put(`/summary/reconciliation-diff/${platformId}/confirm`, data, { params: { month } });
export const revokeReconciliationDiff = (platformId: number, month: string, externalOrderNo: string) =>
  request.delete(`/summary/reconciliation-diff/${platformId}/confirm`, { params: { month, externalOrderNo } });
export const listNoAdConfirmations = (month: string) =>
  request.get('/summary/no-ad-confirmations', { params: { month } });
export const saveNoAdConfirmation = (data: any) => request.post('/summary/no-ad-confirmations', data);
export const removeNoAdConfirmation = (platformId: number, month: string) =>
  request.delete(`/summary/no-ad-confirmations/${platformId}`, { params: { month } });
export const listAdSpendConfirmations = (month: string) =>
  request.get('/summary/ad-spend-confirmations', { params: { month } });
export const saveAdSpendConfirmation = (data: any) =>
  request.post('/summary/ad-spend-confirmations', data);
export const revokeAdSpendConfirmation = (id: number) =>
  request.delete(`/summary/ad-spend-confirmations/${id}`);
export const listCategoryRules = () => request.get('/summary/category-rules');
export const saveCategoryRule = (data: any) => request.post('/summary/category-rules', data);
export const toggleCategoryRule = (id: number, enabled: number) =>
  request.put(`/summary/category-rules/${id}/toggle`, { enabled });
export const listStandardCategories = () => request.get('/summary/standard-categories');
export const listDouyinInsurance = (month: string) =>
  request.get('/uploads/douyin-insurance', { params: { month } });
export const listRecharges = (month?: string) =>
  request.get('/uploads/recharges', { params: { month } });
export const editFlow = (id: number, data: any) => request.put(`/uploads/flows/${id}`, data);
export const voidFlow = (id: number) => request.post(`/uploads/flows/${id}/void`);
export const recoverFlow = (id: number) => request.post(`/uploads/flows/${id}/recover`);
export const listFlows = (platformId: number, month: string) =>
  request.get('/uploads/flows', { params: { platformId, month } });
export const listUnclassified = (month: string) => request.get('/uploads/unclassified', { params: { month } });
export const classifyFlow = (data: any) => request.post('/uploads/classify', data);
export const listAnomalies = () => request.get('/uploads/anomalies');
export const resolveAnomaly = (data: any) => request.post('/uploads/anomalies/resolve', data);
export const listCloudPending = () => request.get('/uploads/cloud-pending');
export const resolveCloudPending = (data: any) => request.post('/uploads/cloud-pending/resolve', data);
export const listLogisticsBills = (month?: string) =>
  request.get('/uploads/logistics-bills', { params: { month } });
export const listSkuAdCosts = (month?: string) =>
  request.get('/uploads/sku-ad-costs', { params: { month } });
export const importSkuAdCosts = (formData: FormData) =>
  request.post('/uploads/sku-ad-import', formData);
export const previewSkuAdCosts = (formData: FormData) =>
  request.post('/uploads/sku-ad-import/preview', formData);
export const saveSkuAdCost = (data: any) => request.post('/uploads/sku-ad-cost', data);
export const removeSkuAdCost = (id: number) => request.delete(`/uploads/sku-ad-costs/${id}`);
export const recoverSkuAdCost = (id: number) => request.post(`/uploads/sku-ad-costs/${id}/recover`);
export const resolveSkuAdCost = (id: number, data: any) =>
  request.put(`/uploads/sku-ad-costs/${id}`, data);
export const mapPendingAdByName = () => request.post('/uploads/sku-ad-costs/map-by-name');
export const createSkuAdCorrection = (id: number, data: any) =>
  request.post(`/uploads/sku-ad-costs/${id}/correction`, data);
export const listSkuAdCorrections = (month?: string) =>
  request.get('/uploads/sku-ad-corrections', { params: { month } });
export const deleteSkuAdCorrection = (id: number) => request.delete(`/uploads/sku-ad-corrections/${id}`);
export const getInterceptAllocation = (billId: number) =>
  request.get(`/uploads/logistics-bills/${billId}/intercept`);
export const saveInterceptAllocation = (billId: number, data: any) =>
  request.post(`/uploads/logistics-bills/${billId}/intercept`, data);
export const getReconciliation = (platformId: number, month: string) =>
  request.get('/uploads/reconciliation', { params: { platformId, month } });
export const getReconcileReminders = () => request.get('/summary/reconcile-reminders');
export const listReconciliationVerifications = (params?: any) =>
  request.get('/summary/reconciliation-verifications', { params });
export const triggerCrossPeriod = (data: any) => request.post('/summary/trigger-cross-period', data);

// ---- 上传 ----
export const uploadBill = (formData: FormData) => request.post('/uploads', formData);
export const listUploads = (params: any) => request.get('/uploads', { params });
export const getUploadDetail = (id: number) => request.get(`/uploads/${id}`);
export const resumeUpload = (id: number) => request.get(`/uploads/${id}/resume`);
export const confirmUpload = (data: any) => request.post('/uploads/confirm', data);
export const reclassifyUpload = (id: number, data: any) => request.post(`/uploads/${id}/reclassify`, data);
export const voidBatch = (id: number, reason?: string) => request.post(`/uploads/${id}/void`, { reason });
export const recoverBatch = (id: number) => request.post(`/uploads/${id}/recover`);
export const manualExpense = (data: any) => request.post('/uploads/manual', data);
export const manualExpenseBatch = (data: any) => request.post('/uploads/manual/batch', data);
export const listUploadTemplates = (platformId?: number) =>
  request.get('/upload-templates', { params: { platformId } });
export const saveUploadTemplate = (data: any) => request.post('/upload-templates', data);
export const removeUploadTemplate = (id: number) => request.delete(`/upload-templates/${id}`);
export const manualEditPlatformData = (platformId: number, data: any) =>
  request.put(`/summary/platform/${platformId}/manual`, data);
export const listExpenseRules = () => request.get('/expense-rules');
export const saveExpenseRule = (data: any) => request.post('/expense-rules', data);
export const removeExpenseRule = (id: number) => request.delete(`/expense-rules/${id}`);
export const listFinanceCategories = () => request.get('/finance-categories');
export const saveFinanceCategory = (data: any) => request.post('/finance-categories', data);
export const removeFinanceCategory = (id: number) => request.delete(`/finance-categories/${id}`);
export const removeUpload = (id: number) => request.delete(`/uploads/${id}`);

// ---- 平台 ----
export const listPlatforms = () => request.get('/platforms');
export const updatePlatform = (id: number, data: any) => request.put(`/platforms/${id}`, data);

// ---- 警戒线 ----
export const listAlertConfigs = () => request.get('/alert/configs');
export const updateAlertConfigs = (data: any) => request.put('/alert/configs', data);
export const getAlertStatus = (month: string) => request.get('/alert/status', { params: { month } });
export const getAlertSuggestions = (params: any) => request.get('/alert/suggest', { params });

// ---- 基础成本 ----
export const listBaseCosts = (params: any) => request.get('/base-costs', { params });
export const createBaseCost = (data: any) => request.post('/base-costs', data);
export const updateBaseCost = (id: number, data: any) => request.put(`/base-costs/${id}`, data);
export const removeBaseCost = (id: number) => request.delete(`/base-costs/${id}`);

// ---- 活动测算 ----
export const listProducts = (platformId?: number) =>
  request.get('/products', { params: { platformId } });
export const createProduct = (data: any) => request.post('/products', data);
export const updateProduct = (id: number, data: any) => request.put(`/products/${id}`, data);
export const removeProduct = (id: number) => request.delete(`/products/${id}`);
export const getProductModel = (viewDate?: string) =>
  request.get('/products/model', { params: viewDate ? { viewDate } : {} });
export const saveProductStandard = (skuId: number, data: any) =>
  request.put(`/product-skus/${skuId}/standard`, data);
export const saveProductSku = (productId: number, data: any) =>
  request.put(`/products/${productId}/skus`, data);
export const removeProductSku = (skuId: number) => request.delete(`/product-skus/${skuId}`);
export const saveSkuPrice = (skuId: number, data: any) =>
  request.put(`/product-skus/${skuId}/price`, data);
export const listSkuPrices = (skuId: number) => request.get(`/product-skus/${skuId}/prices`);
export const setProductSkuStatus = (skuId: number, status: number) =>
  request.put(`/product-skus/${skuId}/status`, { status });
export const moveProductSku = (skuId: number, targetProductId: number) =>
  request.put(`/product-skus/${skuId}/move`, { targetProductId });
export const mergeProducts = (sourceId: number, targetProductId: number) =>
  request.post(`/products/${sourceId}/merge`, { targetProductId });
export const listSkuAliases = () => request.get('/sku-aliases');
export const listUnmappedSkus = () => request.get('/sku-aliases/unmapped');
export const listUnmappedProducts = () => request.get('/sku-aliases/unmapped-products');
export const getDouyinDiagnosis = () => request.get('/sku-aliases/douyin-diagnosis');
export const saveProductAlias = (data: any) => request.post('/sku-aliases/product', data);
export const suggestSkuAliases = () => request.get('/sku-aliases/suggest');
export const saveSkuAlias = (data: any) => request.post('/sku-aliases', data);
export const ignoreSkuAlias = (data: any) => request.post('/sku-aliases/ignore', data);
export const removeSkuAlias = (id: number) => request.delete(`/sku-aliases/${id}`);
export const listRules = () => request.get('/simulation-rules');
export const createRule = (data: any) => request.post('/simulation-rules', data);
export const updateRule = (id: number, data: any) => request.put(`/simulation-rules/${id}`, data);
export const removeRule = (id: number) => request.delete(`/simulation-rules/${id}`);
export const calcSimulation = (data: any) => request.post('/simulation/calc', data);
export const listSimulations = () => request.get('/simulation');
export const listFeeTemplates = (platformId?: number) =>
  request.get('/simulation/fee-templates', { params: { platformId } });
export const saveFeeTemplate = (data: any) => request.post('/simulation/fee-templates', data);
export const removeFeeTemplate = (id: number) => request.delete(`/simulation/fee-templates/${id}`);
export const getEffectiveFeeTemplates = (platformId: number, date?: string) =>
  request.get('/simulation/fee-templates/effective', { params: { platformId, date } });
export const getSimulation = (id: number) => request.get(`/simulation/${id}`);

// ---- 工资 ----
export const listEmployees = () => request.get('/salary/employees');
export const createEmployee = (data: any) => request.post('/salary/employees', data);
export const updateEmployee = (id: number, data: any) => request.put(`/salary/employees/${id}`, data);
export const removeEmployee = (id: number) => request.delete(`/salary/employees/${id}`);
export const listSalary = (month: string) => request.get('/salary', { params: { month } });
export const saveSalary = (data: any) => request.post('/salary', data);
export const removeSalary = (id: number) => request.delete(`/salary/${id}`);
export const listSalaryChanges = (salaryId: number) => request.get(`/salary/${salaryId}/changes`);
export const salarySummary = (month: string) => request.get('/salary/summary', { params: { month } });
export const batchCopySalary = (fromMonth: string, toMonth: string) =>
  request.post('/salary/batch-copy', { fromMonth, toMonth });

// ---- 用户 / 角色 ----
export const listUsers = (params: any) => request.get('/users', { params });
export const createUser = (data: any) => request.post('/users', data);
export const updateUser = (id: number, data: any) => request.put(`/users/${id}`, data);
export const removeUser = (id: number) => request.delete(`/users/${id}`);
export const resetPassword = (id: number, password: string) =>
  request.post(`/users/${id}/reset-password`, { password });
export const listRoles = () => request.get('/roles');
export const listPermissions = () => request.get('/roles/permissions');
export const createRole = (data: any) => request.post('/roles', data);
export const updateRole = (id: number, data: any) => request.put(`/roles/${id}`, data);
export const removeRole = (id: number) => request.delete(`/roles/${id}`);
export const updateRolePermissions = (id: number, permissionIds: number[]) =>
  request.put(`/roles/${id}/permissions`, { permissionIds });

// ---- 日志 ----
export const listOperationLogs = (params: any) => request.get('/logs/operation', { params });
export const listLoginLogs = (params: any) => request.get('/logs/login', { params });
export const getStorageInfo = () => request.get('/logs/storage');

// ---- 报表 ----
export const monthlyReport = (month: string) => request.get('/report/monthly', { params: { month } });

// ---- 短周期经营快报 ----
export const getShortCycleReport = (start: string, end: string, platformId?: number) =>
  request.get('/short-cycle/report', { params: { start, end, platformId } });
export const getShortCycleTrend = (productId: number, end: string, periods = 6) =>
  request.get('/short-cycle/trend', { params: { productId, end, periods } });
export const getShortCycleStatus = (start: string, end: string) =>
  request.get('/short-cycle/status', { params: { start, end } });
export const listShortCycleUploads = (start?: string, end?: string) =>
  request.get('/short-cycle/uploads', { params: { start, end } });
export const voidShortCycleUpload = (id: number) => request.post(`/short-cycle/uploads/${id}/void`);
export const recoverShortCycleUpload = (id: number) => request.post(`/short-cycle/uploads/${id}/recover`);
export const reparseShortCycleUpload = (id: number) => request.post(`/short-cycle/uploads/${id}/reparse`);
export const clearShortCycleData = (start: string, end: string) => request.post('/short-cycle/clear', { start, end });
export const deleteShortCycleAd = (id: number) => request.delete(`/short-cycle/ad-cost/${id}/delete`);
export const listShortCycleAdCosts = (start: string, end: string, platformId?: number) =>
  request.get('/short-cycle/ad-costs', { params: { start, end, platformId } });
export const listShortCycleOrders = (start: string, end: string, platformId?: number, productId?: number) =>
  request.get('/short-cycle/orders', { params: { start, end, platformId, productId } });
export const getShortCycleSkuAnalysis = (start: string, end: string, platformId?: number, productId?: number, onlyUnmapped?: boolean) =>
  request.get('/short-cycle/sku-analysis', { params: { start, end, platformId, productId, onlyUnmapped } });
export const editShortCycleOrder = (id: number, data: any) => request.put(`/short-cycle/orders/${id}`, data);
export const voidShortCycleOrder = (id: number) => request.post(`/short-cycle/orders/${id}/void`);
export const recoverShortCycleOrder = (id: number) => request.post(`/short-cycle/orders/${id}/recover`);
export const uploadShortCycleOrders = (formData: FormData) =>
  request.post('/short-cycle/upload-orders', formData);
export const uploadShortCycleAd = (formData: FormData) =>
  request.post('/short-cycle/upload-ad', formData);
export const previewShortCycleAd = (formData: FormData) =>
  request.post('/short-cycle/upload-ad/preview', formData);
export const saveShortCycleAd = (data: any) => request.post('/short-cycle/ad-cost', data);
export const voidShortCycleAd = (id: number) => request.delete(`/short-cycle/ad-cost/${id}`);
export const recoverShortCycleAd = (id: number) => request.post(`/short-cycle/ad-cost/${id}/recover`);
export const mapShortCycleAd = (id: number, productId: number | null) =>
  request.put(`/short-cycle/ad-cost/${id}/map`, { productId });
export const saveShortCycleAdCorrection = (id: number, data: any) =>
  request.post(`/short-cycle/ad-cost/${id}/correction`, data);
export const listShortCycleAdCorrections = (start?: string, end?: string) =>
  request.get('/short-cycle/ad-corrections', { params: { start, end } });
export const deleteShortCycleAdCorrection = (id: number) =>
  request.delete(`/short-cycle/ad-corrections/${id}`);
export const confirmShortCycleNoAd = (data: any) => request.post('/short-cycle/no-ad', data);
export const listShortCycleNoAds = (start: string, end: string) =>
  request.get('/short-cycle/no-ad', { params: { start, end } });
export const revokeShortCycleNoAd = (id: number) => request.delete(`/short-cycle/no-ad/${id}`);
export const uploadShortCycleLogistics = (formData: FormData) =>
  request.post('/short-cycle/upload-logistics', formData);
export const saveShortCycleLogistics = (data: any) => request.post('/short-cycle/logistics', data);
export const listShortCycleLogistics = (start?: string, end?: string) =>
  request.get('/short-cycle/logistics', { params: { start, end } });
export const voidShortCycleLogistics = (id: number) => request.post(`/short-cycle/logistics/${id}/void`);
export const recoverShortCycleLogistics = (id: number) => request.post(`/short-cycle/logistics/${id}/recover`);
export const deleteShortCycleLogistics = (id: number) => request.delete(`/short-cycle/logistics/${id}`);

// ---- 产品月度经营测算（独立数据域） ----
export const uploadPmOrders = (formData: FormData) =>
  request.post('/product-monthly/upload-orders', formData);
export const uploadPmAd = (formData: FormData) =>
  request.post('/product-monthly/upload-ad', formData);
export const confirmPmNoAd = (data: any) => request.post('/product-monthly/no-ad', data);
export const revokePmNoAd = (month: string, platformId: number) =>
  request.delete('/product-monthly/no-ad', { params: { month, platformId } });
export const listPmBatches = (month: string) =>
  request.get('/product-monthly/batches', { params: { month } });
export const getPmResults = (month: string) =>
  request.get('/product-monthly/results', { params: { month } });
export const getProductTrend = (productId: number, start: string, end: string) =>
  request.get('/product-monthly/trend', { params: { productId, start, end } });
export const listPmOrders = (month: string, platformId?: number, productId?: number, voided?: number) =>
  request.get('/product-monthly/orders', { params: { month, platformId, productId, voided } });
export const editPmOrder = (id: number, data: any) =>
  request.put(`/product-monthly/orders/${id}`, data);
export const batchPmOrders = (data: any) => request.post('/product-monthly/orders/batch', data);
export const voidPmOrder = (id: number) => request.post(`/product-monthly/orders/${id}/void`);
export const recoverPmOrder = (id: number) => request.post(`/product-monthly/orders/${id}/recover`);
export const deletePmOrder = (id: number) => request.delete(`/product-monthly/orders/${id}`);
export const listPmAdCosts = (month: string, platformId?: number) =>
  request.get('/product-monthly/ad-costs', { params: { month, platformId } });
export const editPmAdCost = (id: number, data: any) =>
  request.put(`/product-monthly/ad-costs/${id}`, data);
export const voidPmAdCost = (id: number) => request.post(`/product-monthly/ad-costs/${id}/void`);
export const recoverPmAdCost = (id: number) => request.post(`/product-monthly/ad-costs/${id}/recover`);
export const deletePmAdCost = (id: number) => request.delete(`/product-monthly/ad-costs/${id}`);
export const listPmMappings = () => request.get('/product-monthly/mappings');
export const savePmMapping = (data: any) => request.post('/product-monthly/mappings', data);
export const deletePmMapping = (id: number) => request.delete(`/product-monthly/mappings/${id}`);

"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.disposeDefective = exports.removeDefective = exports.markDefective = exports.moveInventory = exports.addInventory = exports.deductInventory = exports.deleteInventory = exports.updateInventory = exports.getInventoryById = exports.getInventory = exports.createInventory = void 0;
const mongoose_1 = __importDefault(require("mongoose"));
const Inventory_1 = __importDefault(require("../models/Inventory"));
const Category_1 = __importDefault(require("../models/Category"));
const Site_1 = __importDefault(require("../models/Site"));
const createInventory = async (req, res) => {
    try {
        const { name, categoryId, siteData, price, unit, description } = req.body;
        if (!name || !name.trim()) {
            return res
                .status(400)
                .json({ success: false, error: "Name is required" });
        }
        if (!Array.isArray(siteData) || siteData.length === 0) {
            return res
                .status(400)
                .json({ success: false, error: "siteData is required" });
        }
        if (categoryId) {
            const category = await Category_1.default.findById(categoryId);
            if (!category) {
                return res
                    .status(404)
                    .json({ success: false, error: "Category not found" });
            }
        }
        const siteIds = siteData.map((s) => s.siteId);
        const sites = await Site_1.default.find({ _id: { $in: siteIds } });
        if (sites.length !== siteIds.length) {
            return res.status(404).json({
                success: false,
                error: "One or more sites not found",
            });
        }
        const quantities = {};
        const minQuantities = {};
        const defectives = {};
        siteData.forEach((s) => {
            const key = String(s.siteId);
            quantities[key] = Number(s.quantity) || 0;
            minQuantities[key] = Number(s.minQuantity) || 0;
            defectives[key] = Number(s.defective) || 0;
        });
        const inventory = new Inventory_1.default({
            name: name.trim(),
            categoryId,
            siteIds,
            quantities,
            minQuantities,
            defectives,
            price: Number(price) || 0,
            unit: unit || "pcs",
            description: description || "",
        });
        await inventory.save();
        await inventory.populate("categoryId", "name");
        await inventory.populate("siteIds", "name");
        const formattedInventory = formatInventoryResponse(inventory);
        res.status(201).json({
            success: true,
            inventory: formattedInventory,
        });
    }
    catch (error) {
        console.error("Error creating inventory:", error);
        res.status(500).json({
            success: false,
            error: "Error creating inventory item",
        });
    }
};
exports.createInventory = createInventory;
const getInventory = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const skip = (page - 1) * limit;
        const siteId = req.query.siteId;
        const categoryId = req.query.categoryId;
        const search = req.query.search;
        const filter = {};
        if (categoryId)
            filter.categoryId = categoryId;
        if (search)
            filter.name = { $regex: search, $options: "i" };
        if (siteId)
            filter.siteIds = { $in: [siteId] };
        const [inventory, total] = await Promise.all([
            Inventory_1.default.find(filter)
                .populate("categoryId", "name")
                .populate("siteIds", "name")
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit),
            Inventory_1.default.countDocuments(filter),
        ]);
        const formattedInventory = inventory.map((item) => formatInventoryResponse(item));
        res.json({
            success: true,
            inventory: formattedInventory,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
            },
        });
    }
    catch (error) {
        console.error("Error fetching inventory:", error);
        res.status(500).json({
            success: false,
            error: "Error fetching inventory",
        });
    }
};
exports.getInventory = getInventory;
const getInventoryById = async (req, res) => {
    try {
        const inventory = await Inventory_1.default.findById(req.params.id)
            .populate("categoryId", "name")
            .populate("siteIds", "name");
        if (!inventory) {
            return res.status(404).json({
                success: false,
                error: "Inventory item not found",
            });
        }
        res.json({
            success: true,
            inventory: formatInventoryResponse(inventory),
        });
    }
    catch (error) {
        console.error("Error fetching inventory:", error);
        res.status(500).json({
            success: false,
            error: "Error fetching inventory",
        });
    }
};
exports.getInventoryById = getInventoryById;
const updateInventory = async (req, res) => {
    try {
        const { name, categoryId, siteData, price, unit, description } = req.body;
        const inventory = await Inventory_1.default.findById(req.params.id);
        if (!inventory) {
            return res.status(404).json({
                success: false,
                error: "Inventory item not found",
            });
        }
        if (categoryId && categoryId !== inventory.categoryId?.toString()) {
            const category = await Category_1.default.findById(categoryId);
            if (!category) {
                return res.status(404).json({
                    success: false,
                    error: "Category not found",
                });
            }
            inventory.categoryId = categoryId;
        }
        if (siteData && Array.isArray(siteData) && siteData.length > 0) {
            const siteIds = siteData.map((s) => s.siteId);
            const sites = await Site_1.default.find({ _id: { $in: siteIds } });
            if (sites.length !== siteIds.length) {
                return res.status(404).json({
                    success: false,
                    error: "One or more sites not found",
                });
            }
            const quantities = {};
            const minQuantities = {};
            const defectives = {};
            siteData.forEach((s) => {
                const key = String(s.siteId);
                quantities[key] = Number(s.quantity) || 0;
                minQuantities[key] = Number(s.minQuantity) || 0;
                defectives[key] = Number(s.defective) || 0;
            });
            inventory.siteIds = siteIds;
            inventory.quantities = quantities;
            inventory.minQuantities = minQuantities;
            inventory.defectives = defectives;
            inventory.markModified("quantities");
            inventory.markModified("minQuantities");
            inventory.markModified("defectives");
        }
        if (name)
            inventory.name = name.trim();
        if (price !== undefined)
            inventory.price = Number(price) || 0;
        if (unit)
            inventory.unit = unit;
        if (description !== undefined)
            inventory.description = description;
        inventory.lastUpdated = new Date();
        await inventory.save();
        await inventory.populate("categoryId", "name");
        await inventory.populate("siteIds", "name");
        res.json({
            success: true,
            inventory: formatInventoryResponse(inventory),
        });
    }
    catch (error) {
        console.error("Error updating inventory:", error);
        res.status(500).json({
            success: false,
            error: "Error updating inventory",
        });
    }
};
exports.updateInventory = updateInventory;
const deleteInventory = async (req, res) => {
    try {
        const inventory = await Inventory_1.default.findById(req.params.id);
        if (!inventory) {
            return res.status(404).json({
                success: false,
                error: "Inventory item not found",
            });
        }
        await inventory.deleteOne();
        res.json({
            success: true,
            message: "Inventory item deleted successfully",
        });
    }
    catch (error) {
        console.error("Error deleting inventory:", error);
        res.status(500).json({
            success: false,
            error: "Error deleting inventory",
        });
    }
};
exports.deleteInventory = deleteInventory;
const deductInventory = async (req, res) => {
    try {
        const { siteId, quantity } = req.body;
        const inventory = await Inventory_1.default.findById(req.params.id);
        if (!inventory) {
            return res.status(404).json({
                success: false,
                error: "Inventory item not found",
            });
        }
        const siteObjectId = new mongoose_1.default.Types.ObjectId(siteId);
        const siteExists = inventory.siteIds.some((id) => id.equals(siteObjectId));
        if (!siteExists) {
            return res.status(404).json({
                success: false,
                error: "Site not found for this inventory item",
            });
        }
        const key = String(siteId);
        const currentQuantity = inventory.quantities.get(key) || 0;
        const currentDefective = inventory.defectives.get(key) || 0;
        const usableQuantity = Math.max(0, currentQuantity - currentDefective);
        const deductQty = Number(quantity);
        if (!deductQty || deductQty <= 0) {
            return res.status(400).json({
                success: false,
                error: "Quantity must be a positive number",
            });
        }
        if (usableQuantity < deductQty) {
            return res.status(400).json({
                success: false,
                error: `Insufficient usable quantity. Available: ${usableQuantity} (Total: ${currentQuantity}, Defective: ${currentDefective})`,
            });
        }
        inventory.quantities.set(key, currentQuantity - deductQty);
        inventory.markModified("quantities");
        inventory.lastUpdated = new Date();
        await inventory.save();
        res.json({
            success: true,
            message: "Inventory deducted successfully",
            remainingQuantity: inventory.quantities.get(key),
        });
    }
    catch (error) {
        console.error("Error deducting inventory:", error);
        res.status(500).json({
            success: false,
            error: "Error deducting inventory",
        });
    }
};
exports.deductInventory = deductInventory;
const addInventory = async (req, res) => {
    try {
        const { siteId, quantity } = req.body;
        const inventory = await Inventory_1.default.findById(req.params.id);
        if (!inventory) {
            return res.status(404).json({
                success: false,
                error: "Inventory item not found",
            });
        }
        const addQuantity = Number(quantity);
        if (!addQuantity || addQuantity <= 0) {
            return res.status(400).json({
                success: false,
                error: "Quantity must be a positive number",
            });
        }
        const siteObjectId = new mongoose_1.default.Types.ObjectId(siteId);
        const siteExists = inventory.siteIds.some((id) => id.equals(siteObjectId));
        if (!siteExists) {
            return res.status(404).json({
                success: false,
                error: "Site not found for this inventory item",
            });
        }
        const key = String(siteId);
        const currentQuantity = inventory.quantities.get(key) || 0;
        const newQuantity = currentQuantity + addQuantity;
        inventory.quantities.set(key, newQuantity);
        inventory.markModified("quantities");
        inventory.lastUpdated = new Date();
        await inventory.save();
        res.json({
            success: true,
            message: "Inventory added successfully",
            newQuantity,
            addedQuantity: addQuantity,
        });
    }
    catch (error) {
        console.error("Error adding inventory:", error);
        res.status(500).json({
            success: false,
            error: "Error adding inventory",
        });
    }
};
exports.addInventory = addInventory;
const moveInventory = async (req, res) => {
    try {
        const { fromSiteId, toSiteId, quantity } = req.body;
        const inventory = await Inventory_1.default.findById(req.params.id);
        if (!inventory) {
            return res.status(404).json({
                success: false,
                error: "Inventory item not found",
            });
        }
        if (fromSiteId === toSiteId) {
            return res.status(400).json({
                success: false,
                error: "Source and destination sites must be different",
            });
        }
        const moveQuantity = Number(quantity);
        if (!moveQuantity || moveQuantity <= 0) {
            return res.status(400).json({
                success: false,
                error: "Quantity must be a positive number",
            });
        }
        const fromSiteObjectId = new mongoose_1.default.Types.ObjectId(fromSiteId);
        const fromSiteExists = inventory.siteIds.some((id) => id.equals(fromSiteObjectId));
        if (!fromSiteExists) {
            return res.status(404).json({
                success: false,
                error: "Source site not found for this inventory item",
            });
        }
        const toSiteObjectId = new mongoose_1.default.Types.ObjectId(toSiteId);
        const toSiteExists = inventory.siteIds.some((id) => id.equals(toSiteObjectId));
        if (!toSiteExists) {
            return res.status(404).json({
                success: false,
                error: "Destination site not found for this inventory item",
            });
        }
        const fromKey = String(fromSiteId);
        const toKey = String(toSiteId);
        const fromQuantity = inventory.quantities.get(fromKey) || 0;
        const fromDefective = inventory.defectives.get(fromKey) || 0;
        const fromUsable = Math.max(0, fromQuantity - fromDefective);
        if (fromUsable < moveQuantity) {
            return res.status(400).json({
                success: false,
                error: `Insufficient usable quantity at source site. Available: ${fromUsable} (Total: ${fromQuantity}, Defective: ${fromDefective})`,
            });
        }
        const toQuantity = inventory.quantities.get(toKey) || 0;
        inventory.quantities.set(fromKey, fromQuantity - moveQuantity);
        inventory.quantities.set(toKey, toQuantity + moveQuantity);
        inventory.markModified("quantities");
        inventory.lastUpdated = new Date();
        await inventory.save();
        await inventory.populate("categoryId", "name");
        await inventory.populate("siteIds", "name");
        res.json({
            success: true,
            message: "Inventory moved successfully",
            inventory: formatInventoryResponse(inventory),
            fromSiteRemaining: inventory.quantities.get(fromKey),
            toSiteNewQuantity: inventory.quantities.get(toKey),
        });
    }
    catch (error) {
        console.error("Error moving inventory:", error);
        res.status(500).json({
            success: false,
            error: "Error moving inventory",
        });
    }
};
exports.moveInventory = moveInventory;
const markDefective = async (req, res) => {
    try {
        const { siteId, quantity } = req.body;
        const inventory = await Inventory_1.default.findById(req.params.id);
        if (!inventory) {
            return res.status(404).json({
                success: false,
                error: "Inventory item not found",
            });
        }
        const defectiveQuantity = Number(quantity);
        if (!defectiveQuantity || defectiveQuantity <= 0) {
            return res.status(400).json({
                success: false,
                error: "Quantity must be a positive number",
            });
        }
        const siteObjectId = new mongoose_1.default.Types.ObjectId(siteId);
        const siteExists = inventory.siteIds.some((id) => id.equals(siteObjectId));
        if (!siteExists) {
            return res.status(404).json({
                success: false,
                error: "Site not found for this inventory item",
            });
        }
        const key = String(siteId);
        const currentQuantity = inventory.quantities.get(key) || 0;
        const currentDefective = inventory.defectives.get(key) || 0;
        const currentUsable = Math.max(0, currentQuantity - currentDefective);
        if (currentUsable < defectiveQuantity) {
            return res.status(400).json({
                success: false,
                error: `Insufficient usable quantity. Available: ${currentUsable} (Total: ${currentQuantity}, Already Defective: ${currentDefective})`,
            });
        }
        const newDefective = currentDefective + defectiveQuantity;
        inventory.defectives.set(key, newDefective);
        inventory.markModified("defectives");
        inventory.lastUpdated = new Date();
        await inventory.save();
        res.json({
            success: true,
            message: "Items marked as defective successfully",
            defectiveQuantity: newDefective,
            remainingUsable: Math.max(0, currentQuantity - newDefective),
        });
    }
    catch (error) {
        console.error("Error marking items as defective:", error);
        res.status(500).json({
            success: false,
            error: "Error marking items as defective",
        });
    }
};
exports.markDefective = markDefective;
const removeDefective = async (req, res) => {
    try {
        const { siteId, quantity } = req.body;
        const inventory = await Inventory_1.default.findById(req.params.id);
        if (!inventory) {
            return res.status(404).json({
                success: false,
                error: "Inventory item not found",
            });
        }
        const restoreQuantity = Number(quantity);
        if (!restoreQuantity || restoreQuantity <= 0) {
            return res.status(400).json({
                success: false,
                error: "Quantity must be a positive number",
            });
        }
        const siteObjectId = new mongoose_1.default.Types.ObjectId(siteId);
        const siteExists = inventory.siteIds.some((id) => id.equals(siteObjectId));
        if (!siteExists) {
            return res.status(404).json({
                success: false,
                error: "Site not found for this inventory item",
            });
        }
        const key = String(siteId);
        const currentQuantity = inventory.quantities.get(key) || 0;
        const currentDefective = inventory.defectives.get(key) || 0;
        if (currentDefective < restoreQuantity) {
            return res.status(400).json({
                success: false,
                error: `Cannot restore more than defective count. Defective: ${currentDefective}`,
            });
        }
        const newDefective = currentDefective - restoreQuantity;
        inventory.defectives.set(key, newDefective);
        inventory.markModified("defectives");
        inventory.lastUpdated = new Date();
        await inventory.save();
        res.json({
            success: true,
            message: "Items restored from defective successfully",
            defectiveQuantity: newDefective,
            usableQuantity: Math.max(0, currentQuantity - newDefective),
        });
    }
    catch (error) {
        console.error("Error restoring defective items:", error);
        res.status(500).json({
            success: false,
            error: "Error restoring defective items",
        });
    }
};
exports.removeDefective = removeDefective;
const disposeDefective = async (req, res) => {
    try {
        const { siteId, quantity } = req.body;
        const inventory = await Inventory_1.default.findById(req.params.id);
        if (!inventory) {
            return res.status(404).json({
                success: false,
                error: "Inventory item not found",
            });
        }
        const disposeQuantity = Number(quantity);
        if (!disposeQuantity || disposeQuantity <= 0) {
            return res.status(400).json({
                success: false,
                error: "Quantity must be a positive number",
            });
        }
        const siteObjectId = new mongoose_1.default.Types.ObjectId(siteId);
        const siteExists = inventory.siteIds.some((id) => id.equals(siteObjectId));
        if (!siteExists) {
            return res.status(404).json({
                success: false,
                error: "Site not found for this inventory item",
            });
        }
        const key = String(siteId);
        const currentQuantity = inventory.quantities.get(key) || 0;
        const currentDefective = inventory.defectives.get(key) || 0;
        if (currentDefective < disposeQuantity) {
            return res.status(400).json({
                success: false,
                error: `Cannot dispose more than defective count. Defective: ${currentDefective}`,
            });
        }
        const newQuantity = currentQuantity - disposeQuantity;
        const newDefective = currentDefective - disposeQuantity;
        inventory.quantities.set(key, newQuantity);
        inventory.defectives.set(key, newDefective);
        inventory.markModified("quantities");
        inventory.markModified("defectives");
        inventory.lastUpdated = new Date();
        await inventory.save();
        res.json({
            success: true,
            message: "Defective items disposed successfully",
            remainingQuantity: newQuantity,
            remainingDefective: newDefective,
        });
    }
    catch (error) {
        console.error("Error disposing defective items:", error);
        res.status(500).json({
            success: false,
            error: "Error disposing defective items",
        });
    }
};
exports.disposeDefective = disposeDefective;
// Helper: safely read a value from a Map or plain object
function readMapValue(mapLike, key) {
    if (!mapLike)
        return 0;
    if (typeof mapLike.get === "function") {
        return mapLike.get(key) || 0;
    }
    return Number(mapLike[key]) || 0;
}
const formatInventoryResponse = (inventory) => {
    const itemPrice = Number(inventory.price) || 0;
    const sitesData = inventory.siteIds.map((site) => {
        const siteId = site._id || site;
        const key = siteId.toString();
        const quantity = readMapValue(inventory.quantities, key);
        const minQuantity = readMapValue(inventory.minQuantities, key);
        const defective = readMapValue(inventory.defectives, key);
        const usableQuantity = Math.max(0, quantity - defective);
        return {
            siteId: key,
            siteName: site.name || "Unknown",
            quantity,
            usableQuantity,
            defective,
            minQuantity,
            price: itemPrice,
            totalValue: usableQuantity * itemPrice,
        };
    });
    const totalValue = sitesData.reduce((sum, s) => sum + s.totalValue, 0);
    const totalQuantity = sitesData.reduce((sum, s) => sum + s.quantity, 0);
    const totalUsable = sitesData.reduce((sum, s) => sum + s.usableQuantity, 0);
    const totalDefective = sitesData.reduce((sum, s) => sum + s.defective, 0);
    return {
        _id: inventory._id,
        name: inventory.name,
        categoryId: inventory.categoryId,
        sitesData,
        siteIds: inventory.siteIds,
        price: itemPrice,
        unit: inventory.unit,
        description: inventory.description,
        totalQuantity,
        totalUsable,
        totalDefective,
        totalValue,
        lastUpdated: inventory.lastUpdated,
        createdAt: inventory.createdAt,
        updatedAt: inventory.updatedAt,
    };
};

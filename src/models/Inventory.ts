// models/Inventory.ts
import mongoose, { Schema, Document } from "mongoose";

export interface IInventory extends Document {
  name: string;
  categoryId: mongoose.Types.ObjectId;
  siteIds: mongoose.Types.ObjectId[];
  quantities: Map<string, number>; // siteId -> quantity
  minQuantities: Map<string, number>; // siteId -> minQuantity
  defectives: Map<string, number>; // siteId -> defective quantity
  price: number; // single price per item
  unit: string;
  description?: string;
  lastUpdated: Date;
  totalValue: number;
}

const InventorySchema = new Schema<IInventory>(
  {
    name: { type: String, required: true },
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: "Category",
      required: true,
    },
    siteIds: [{ type: Schema.Types.ObjectId, ref: "Site", required: true }],
    quantities: {
      type: Map,
      of: Number,
      default: new Map(),
    },
    minQuantities: {
      type: Map,
      of: Number,
      default: new Map(),
    },
    defectives: {
      type: Map,
      of: Number,
      default: new Map(),
    },
    price: { type: Number, required: true, default: 0 },
    unit: { type: String, required: true, default: "pcs" },
    description: { type: String },
    lastUpdated: { type: Date, default: Date.now },
    totalValue: { type: Number, default: 0 },
  },
  { timestamps: true },
);

InventorySchema.index({ siteIds: 1 });
InventorySchema.index({ name: 1 });
InventorySchema.index({ categoryId: 1 });
InventorySchema.index({ siteIds: 1, name: 1 });
InventorySchema.index({ siteIds: 1, categoryId: 1 });
InventorySchema.index({ lastUpdated: -1 });

// Compute total value from usable quantity * price
InventorySchema.pre("save", function (next) {
  let totalUsable = 0;
  for (const [siteId, quantity] of this.quantities) {
    const defective = this.defectives.get(siteId) || 0;
    const usable = Math.max(0, quantity - defective);
    totalUsable += usable;
  }
  this.totalValue = totalUsable * (this.price || 0);
  next();
});

export default mongoose.model<IInventory>("Inventory", InventorySchema);

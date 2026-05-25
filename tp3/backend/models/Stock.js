const mongoose = require('mongoose');

const StockSchema = new mongoose.Schema(
  {
    ticker: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    empresa: {
      type: String,
      required: true,
      trim: true,
    },
    data_compra: {
      type: String, // Guardar como string 'YYYY-MM-DD' para compatibilidade com o Angular
      required: true,
    },
    quantidade: {
      type: Number,
      required: true,
      min: 1,
    },
    preco_compra: {
      type: Number,
      required: true,
      min: 0,
    },
    preco_simulado: {
      type: Number,
      default: null,
    },
  },
  {
    timestamps: { createdAt: 'criado_em', updatedAt: 'atualizado_em' },
    // Transformar _id para id na serialização JSON (compatibilidade com Angular)
    toJSON: {
      virtuals: true,
      transform: function (doc, ret) {
        ret.id = ret._id.toString();
        delete ret.__v;
      },
    },
  }
);

module.exports = mongoose.model('Stock', StockSchema, 'portfolio_stocks');

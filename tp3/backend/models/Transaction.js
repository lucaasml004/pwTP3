const mongoose = require('mongoose');

const TransactionSchema = new mongoose.Schema(
  {
    ticker: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
    },
    empresa: {
      type: String,
      required: true,
      trim: true,
    },
    tipo: {
      type: String,
      required: true,
      enum: ['BUY', 'SELL'],
    },
    quantidade: {
      type: Number,
      required: true,
      min: 1,
    },
    preco: {
      type: Number,
      required: true,
      min: 0.01,
    },
    data: {
      type: String, // Formato YYYY-MM-DD
      required: true,
    },
  },
  {
    timestamps: { createdAt: 'criado_em', updatedAt: 'atualizado_em' },
    toJSON: {
      virtuals: true,
      transform: function (doc, ret) {
        ret.id = ret._id.toString();
        delete ret.__v;
      },
    },
  }
);

module.exports = mongoose.model('Transaction', TransactionSchema, 'portfolio_transactions');

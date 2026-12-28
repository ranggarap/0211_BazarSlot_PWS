module.exports = (sequelize, DataTypes) => {
  const Qris = sequelize.define('Qris', {
    id_qris: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    kode_qris: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    gambar: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    aktif: {
      type: DataTypes.SMALLINT,
      allowNull: false,
      defaultValue: 1,
      validate: { isIn: [[0, 1]] },
    },
    updated_by: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
  }, {
    tableName: 'qris',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
  });

  Qris.associate = (models) => {
    Qris.belongsTo(models.User, { foreignKey: 'updated_by', as: 'pengubah' });
  };

  return Qris;
};

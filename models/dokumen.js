module.exports = (sequelize, DataTypes) => {
  const Dokumen = sequelize.define('Dokumen', {
    id_dokumen: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    id_pembayaran: {
      type: DataTypes.INTEGER,
      allowNull: false,
      unique: true,
    },
    jenis: {
      type: DataTypes.STRING(15),
      allowNull: false,
      defaultValue: 'ASLI',
      validate: { isIn: [['ASLI', 'TERBIT_ULANG']] },
    },
    nomor_dokumen: {
      type: DataTypes.STRING(50),
      allowNull: false,
      unique: true,
    },
    tgl_terbit: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    file_path: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    konten_hash: {
      type: DataTypes.CHAR(64),
      allowNull: true,
    },
  }, {
    tableName: 'dokumen',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: false,
  });

  Dokumen.associate = (models) => {
    Dokumen.belongsTo(models.Pembayaran, { foreignKey: 'id_pembayaran', as: 'pembayaran' });
  };

  return Dokumen;
};

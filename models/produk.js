module.exports = (sequelize, DataTypes) => {
  const Produk = sequelize.define('Produk', {
    id_produk: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    id_pendaftaran: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    nama_produk: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    kategori: {
      type: DataTypes.STRING(60),
      allowNull: true,
    },
    deskripsi: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    harga: {
      type: DataTypes.BIGINT,
      allowNull: false,
      defaultValue: 0,
    },
    stok: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    gambar: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
  }, {
    tableName: 'produk',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
  });

  Produk.associate = (models) => {
    Produk.belongsTo(models.Pendaftaran, { foreignKey: 'id_pendaftaran', as: 'pendaftaran' });
  };

  return Produk;
};

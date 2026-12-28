module.exports = (sequelize, DataTypes) => {
  const Pendaftaran = sequelize.define('Pendaftaran', {
    id_pendaftaran: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    id_user: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    id_event: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    id_lapak: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    nama_usaha: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    jenis_usaha: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    deskripsi: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    dokumen: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    status: {
      type: DataTypes.STRING(15),
      allowNull: false,
      defaultValue: 'MENUNGGU',
      validate: { isIn: [['MENUNGGU', 'DITERIMA', 'DITOLAK', 'DIBATALKAN']] },
    },
    catatan_admin: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  }, {
    tableName: 'pendaftaran',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
  });

  Pendaftaran.associate = (models) => {
    Pendaftaran.belongsTo(models.User, { foreignKey: 'id_user', as: 'user' });
    Pendaftaran.belongsTo(models.Event, { foreignKey: 'id_event', as: 'event' });
    Pendaftaran.belongsTo(models.Lapak, { foreignKey: 'id_lapak', as: 'lapak' });
    Pendaftaran.hasOne(models.Pembayaran, { foreignKey: 'id_pendaftaran', as: 'pembayaran' });
    Pendaftaran.hasMany(models.Produk, { foreignKey: 'id_pendaftaran', as: 'produk' });
  };

  return Pendaftaran;
};

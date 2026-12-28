module.exports = (sequelize, DataTypes) => {
  const Pembayaran = sequelize.define('Pembayaran', {
    id_pembayaran: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    id_pendaftaran: {
      type: DataTypes.INTEGER,
      allowNull: false,
      unique: true,
    },
    jumlah: {
      type: DataTypes.BIGINT,
      allowNull: false,
      defaultValue: 0,
    },
    kode_qris: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    bukti_bayar: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    tgl_bayar: {
      type: DataTypes.DATEONLY,
      allowNull: true,
    },
    status: {
      type: DataTypes.STRING(25),
      allowNull: false,
      defaultValue: 'BELUM_BAYAR',
      validate: { isIn: [['BELUM_BAYAR', 'MENUNGGU_VERIFIKASI', 'LUNAS', 'DITOLAK']] },
    },
    verified_by: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    verified_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  }, {
    tableName: 'pembayaran',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
  });

  Pembayaran.associate = (models) => {
    Pembayaran.belongsTo(models.Pendaftaran, { foreignKey: 'id_pendaftaran', as: 'pendaftaran' });
    Pembayaran.belongsTo(models.User, { foreignKey: 'verified_by', as: 'verifikator' });
    Pembayaran.hasOne(models.Dokumen, { foreignKey: 'id_pembayaran', as: 'dokumen' });
  };

  return Pembayaran;
};

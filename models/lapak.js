module.exports = (sequelize, DataTypes) => {
  const Lapak = sequelize.define('Lapak', {
    id_lapak: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    id_event: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    kode_lapak: {
      type: DataTypes.STRING(20),
      allowNull: false,
    },
    blok: {
      type: DataTypes.STRING(10),
      allowNull: true,
    },
    ukuran: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    biaya_sewa: {
      type: DataTypes.BIGINT,
      allowNull: false,
      defaultValue: 0,
    },
    fasilitas: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    status: {
      type: DataTypes.STRING(10),
      allowNull: false,
      defaultValue: 'TERSEDIA',
      validate: { isIn: [['TERSEDIA', 'DIPESAN', 'DIBAYAR', 'NONAKTIF']] },
    },
    gambar: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
  }, {
    tableName: 'lapak',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
  });

  Lapak.associate = (models) => {
    Lapak.belongsTo(models.Event, { foreignKey: 'id_event', as: 'event' });
    Lapak.hasMany(models.Pendaftaran, { foreignKey: 'id_lapak', as: 'pendaftaran' });
  };

  return Lapak;
};

module.exports = (sequelize, DataTypes) => {
  const Event = sequelize.define('Event', {
    id_event: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    nama_event: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    deskripsi: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    tgl_mulai: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    tgl_selesai: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    lokasi: {
      type: DataTypes.STRING(200),
      allowNull: false,
    },
    kuota: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    biaya_sewa: {
      type: DataTypes.BIGINT,
      allowNull: false,
      defaultValue: 0,
    },
    status: {
      type: DataTypes.STRING(10),
      allowNull: false,
      defaultValue: 'DRAFT',
      validate: { isIn: [['DRAFT', 'PUBLISHED', 'CLOSED']] },
    },
    banner: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
  }, {
    tableName: 'events',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
  });

  Event.associate = (models) => {
    Event.hasMany(models.Lapak, { foreignKey: 'id_event', as: 'lapak' });
    Event.hasMany(models.Pendaftaran, { foreignKey: 'id_event', as: 'pendaftaran' });
  };

  return Event;
};

const dotenv = require("dotenv");
const express = require('express');
const app = express();
const cors = require('cors');
dotenv.config();
const stripe = require("stripe")(process.env.PAYMENT_GATEWAY_KEY)
const port = process.env.PORT || 3000;
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');

app.use(cors());
app.use(express.json());

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(process.env.MONGODB_URL, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  }
});

async function run() {
  try {
    // Connect the client to the server	(optional starting in v4.7)
    await client.connect();

    const parcelCollection = client.db('parcelDB').collection('parcels');
    const paymentsCollection = client.db('parcelDB').collection('payments');

    app.get('/parcels', async (req, res) => {
      const parcels = await parcelCollection.find().toArray();
      res.send(parcels);
    });

    // parcels api
    app.get('/parcels', async (req, res) => {
      try {
        const userEmail = req.query.email;
        const query = userEmail ? { created_by: userEmail } : {};
        const options = {
          sort: { createdAt: -1 },
        };
        const parcels = await parcelCollection.find(query, options).toArray();
        res.send(parcels);
      } catch (error) {
        console.error('Error inserting parcel:', error);
        res.status(500).send({ message: 'Failed to create parcel' })
      }
    })

    app.get('/parcels/:id', async (req, res) => {
      try {
        const id = req.params.id;
        const parcel = await parcelCollection.findOne({ _id: new ObjectId(id) });
        if (!parcel) {
          return res.status(404).send({ message: 'Parcel not fond' })
        };
        res.send(parcel);
      } catch (error) {
        console.error('Error fetching parcel', error);
        res.status(500).send({ message: 'Failed to fetching parcel' });
      }
    })

    app.post('/parcels', async (req, res) => {
      try {
        const newParcel = req.body;
        const result = await parcelCollection.insertOne(newParcel);
        res.status(201).send(result);
      } catch (error) {
        console.error('Error inserting parcel:', error);
        res.status(500).send({ message: 'Failed to create parcel' })
      }
    });

    app.delete('/parcels/:id', async (req, res) => {
      try {
        const id = req.params.id;
        const result = await parcelCollection.deleteOne({ _id: new ObjectId(id) });
        res.send(result);
      } catch (error) {
        console.error('Error deleting parcel:', error);
        res.status(500).send({ message: 'failed to delete parcel' })
      }
    });

    app.post('/tracking',async(req,res)=> {
      try{
        const{tracking_id,parcel_id,status,message,updated_by=''} = req.body;
      const log ={
        tracking_id,
        parcel_id:parcel_id ? new ObjectId(parcel_id):undefined,
        status,
        message,
        time:new Date(),
        updated_by
      };
      const result = await paymentsCollection.insertOne(log);
      res.send({message:true,insertedId:result.insertedId})
      }catch(error){
        console.error('Error fetching tracking',error);
        res.status(500).send({message:'Failed to post tracking'});
      }
    })

    app.get('/payments',async(req,res)=> {
      try{
        const userEmail = req.query.email;
        const query = userEmail ? {email:userEmail} : {};
        const options = {sort:{paid_at: -1}};
        const payments = await paymentsCollection.find(query,options).toArray();
        res.send(payments);
      }catch(error){
        console.error('Error fetching payment history:',error);
        res.status(500).send({message:'Failed to get payments'});
      }
    })

    // POST: Record payment and update parcel status
    app.post('/payments', async (req, res) => {
      try {
        const { parcelId, email, amount, paymentMethod, transactionId } = req.body;

        // 1. Update parcel's payment_status
        const updateResult = await parcelCollection.updateOne(
          { _id: new ObjectId(parcelId) },
          {
            $set: {
              payment_status: 'paid'
            }
          }
        );

        if (updateResult.modifiedCount === 0) {
          return res.status(404).send({ message: 'Parcel not found or already paid' });
        }

        // 2. Insert payment record
        const paymentDoc = {
          parcelId,
          email,
          amount,
          paymentMethod,
          transactionId,
          paid_at_string: new Date().toISOString(),
          paid_at: new Date(),
        };

        const paymentResult = await paymentsCollection.insertOne(paymentDoc);

        res.status(201).send({
          message: 'Payment recorded and parcel marked as paid',
          insertedId: paymentResult.insertedId,
        });

      } catch (error) {
        console.error('Payment processing failed:', error);
        res.status(500).send({ message: 'Failed to record payment' });
      }
    });

    app.post('/create-payment-intent', async (req, res) => {
      const amountInCents = req.body.amountInCents;
      try {
        const paymentIntent = await stripe.paymentIntents.create({
          amount: amountInCents,
          currency: 'usd',
          payment_method_types: ['card'],
        });
        res.json({ clientSecret: paymentIntent.client_secret })
      } catch (error) {
        res.status(500).json({ error: error.message })
      }
    })

    // Send a ping to confirm a successful connection
    await client.db("admin").command({ ping: 1 });
    console.log("Pinged your deployment. You successfully connected to MongoDB!");
  } finally {

  }
}
run().catch(console.dir);


app.get('/', (req, res) => {
  res.send('Parcel Server is running')
});

app.listen(port, () => {
  console.log(`Server is listening on port ${port}`)
});